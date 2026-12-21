import {roomView} from './room-view.js?v=83';
import {durationLabel} from './duration-label.js';
export function createVideoMeeting({ agenda, completeVideoMeeting, notify, redraw, openModal, closeModal, getUser, report, escape }) {
  const dialog = document.getElementById('dialog');
  let current;
  let sdkPromise;

  function loadSdk() {
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = './livekit-client.js';
      tag.onload = () => window.LivekitClient ? resolve(window.LivekitClient) : reject(Error('SDK unavailable'));
      tag.onerror = () => reject(Error('SDK unavailable'));
      document.head.append(tag);
    }).catch(error => {
      sdkPromise = undefined;
      throw error;
    });
    return sdkPromise;
  }

  async function callApi(operation, id, user = getUser()) {
    if (!user?.emailVerified) throw Error('이메일 인증을 마친 계정으로 로그인해주세요.');
    const response = await fetch('./api/video/' + operation, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + await user.getIdToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ meetingId: id }),
      signal: AbortSignal.timeout(22000)
    }).catch(() => { throw Error('화상방 서버에 연결하지 못했어요. 잠시 후 다시 시도해주세요.'); });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(data.error || '화상방이 아직 준비되지 않았어요. 사서에게 문의해주세요.');
    return data;
  }

  function disconnect() {
    const session = current;
    if (!session) return;
    current = undefined;
    session.view?.dispose();
    session.unsubscribeAgenda?.();
    clearTimeout(session.timer);
    clearInterval(session.clock);
    void session.room?.disconnect().catch(() => {});
  }

  async function stop(id) {
    await callApi('stop', id);
  }

  function finish(session,meeting) {
    if(current!==session)return;
    const active=dialog.open && dialog.contains(session.panel);
    disconnect();
    if(!active)return;
    closeModal();
    redraw?.();
    if(session.joined && getUser()?.uid===session.uid)agenda?.invite(meeting,true);
  }

  function refresh(user, meetings) {
    const session = current;
    const saved=session && meetings.find(m=>m.id===session.id);
    if(session && user?.uid===session.uid && saved?.status==='completed')return finish(session,saved);
    if (session && (user?.uid !== session.uid || !meetings.some(m => m.id === session.id && m.status === 'confirmed'))) {
      disconnect();
      if (dialog.contains(session.panel) && dialog.open) closeModal();
    }
  }

  dialog.addEventListener('close', () => {
    if (!dialog.open || (current && !dialog.contains(current.panel))) disconnect();
  });
  window.addEventListener('pagehide', disconnect);
  window.addEventListener('hashchange', () => {
    if (!current) return;
    disconnect();
    closeModal();
  });

  function open(meeting) {
    const user = getUser();
    if (!user?.emailVerified || meeting?.status !== 'confirmed' || !meeting.participants?.includes(user.uid)) return;
    disconnect();
    openModal('화상 멘토링', '<section class="modal-body video-meeting">' +
      '<p class="video-time">' + escape(durationLabel(meeting.slotLabel)) + '</p>' +
      '<p class="video-countdown" role="timer"></p><div class="video-stage" hidden><div data-video="remote" class="video-remotes"></div>' +
      '<div class="video-tile"><span>내 화면</span><div data-video="local"></div></div></div>' +
      '<p class="video-status" role="status" aria-live="polite">예약 시작 시각부터 입장할 수 있어요. 카메라와 마이크는 입장 후 켤 수 있어요.</p>' +
      '<div class="video-controls"><button class="btn primary" type="button" data-video="join">화상방 입장</button>' +
      '<button class="btn" type="button" data-video="camera" aria-pressed="false" hidden>카메라 켜기</button>' +
      '<button class="btn" type="button" data-video="mic" aria-pressed="false" hidden>마이크 켜기</button>' +
      '<button class="btn" type="button" data-video="audio" hidden>상대 소리 듣기</button>' +
      '<button class="btn" type="button" data-video="report" hidden>나가기 및 신고</button>' +
      '<button class="btn" type="button" data-video="leave" hidden>나가기</button>' +
      (user.uid===meeting.mentorUid ? '<button class="btn" type="button" data-video="end" hidden>멘토링 종료</button>' : '') + '</div></section>', true);
    const panel = dialog.querySelector('.video-meeting');
    const select = name => panel.querySelector('[data-video="' + name + '"]');
    const join = select('join'), camera = select('camera'), mic = select('mic'), audio = select('audio');
    const end = select('end'), leave = select('leave'), reportButton = select('report');
    const stage = panel.querySelector('.video-stage'), status = panel.querySelector('.video-status');
    const media = new Map();
    const session = { id: meeting.id, uid: user.uid, panel, room: null, timer: null };
    current = session;
    const view=session.view=roomView(dialog,panel,session,()=>current===session);
    session.unsubscribeAgenda=agenda?.mount(meeting,panel);

    function showConnected(connected) {
      stage.hidden = !connected;
      if(end) end.hidden = !connected;
      view.connected(connected);
      join.hidden = connected;
      for (const button of [camera, mic, reportButton, leave]) button.hidden = !connected;
      audio.hidden = !connected || session.room.canPlaybackAudio;
      if (!connected) {
        for (const track of media.keys()) detach(track);
        select('remote').replaceChildren();
        for (const [button, label] of [[camera, '카메라'], [mic, '마이크']]) {
          button.setAttribute('aria-pressed', 'false');
          button.textContent = label + ' 켜기';
        }
      }
    }

    function remoteTile(participant) {
      let tile = [...select('remote').children].find(el => el.dataset.identity === participant.identity);
      if (!tile) {
        tile = document.createElement('div'); tile.className = 'video-tile'; tile.dataset.identity = participant.identity;
        const label = document.createElement('span');
        label.textContent = participant.name || (participant.identity === 'mentor' ? '멘토' : '멘티');
        tile.append(label); select('remote').append(tile);
      }
      return tile;
    }
    function attach(track, target, participant, screen=false) {
      if(current!==session)return;
      detach(track);
      const element = track.attach();
      element.autoplay = true;
      if (element instanceof HTMLVideoElement) {
        element.playsInline = true;
        element.muted = target === 'local';
      }
      if(screen)view.add(element,participant);
      else (target === 'remote' ? remoteTile(participant) : select(target)).append(element);
      media.set(track, element);
    }

    function detach(track) {
      const element = media.get(track);
      if (!element) return;
      view.remove(element);
      track.detach(element);
      element.remove();
      media.delete(track);
    }

    join.onclick = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices) {
        status.textContent = '휴대폰의 Safari 또는 Chrome에서 원주도서관을 HTTPS 주소로 열어주세요.';
        return;
      }
      join.disabled = true;
      status.textContent = '예약과 화상방 연결을 확인하고 있어요…';
      let room;
      try {
        const [pass, sdk] = await Promise.all([callApi('token', meeting.id, user), loadSdk()]);
        if (current !== session || !panel.isConnected || !dialog.open) return;
        session.deadline=Date.now()+pass.validForMs;
        if (!sdk.isBrowserSupported()) throw Error('이 브라우저에서는 화상 통화를 지원하지 않아요. Safari 또는 Chrome으로 열어주세요.');
        room = new sdk.Room({ adaptiveStream: true });
        clearTimeout(session.timer);
        session.room = room;
        const isShare=pub=>pub.source===sdk.Track.Source.ScreenShare;
        room.on(sdk.RoomEvent.ActiveSpeakersChanged,list=>{if(session.room===room)view.speakers(list)});
        room.on(sdk.RoomEvent.TrackSubscribed, (track, publication, participant) => attach(track, 'remote', participant,isShare(publication)));
        room.on(sdk.RoomEvent.TrackUnsubscribed, detach);
        room.on(sdk.RoomEvent.LocalTrackPublished, publication => {
          if (publication.track?.kind === 'video') attach(publication.track, 'local',null,isShare(publication));
        });
        room.on(sdk.RoomEvent.LocalTrackUnpublished, publication => {
          if(publication.track)detach(publication.track);
          if(isShare(publication))for(const [track,el] of media)if(el.closest('[data-own]'))detach(track);
        });
        room.on(sdk.RoomEvent.AudioPlaybackStatusChanged, () => { audio.hidden = room.canPlaybackAudio || join.hidden === false; });
        room.on(sdk.RoomEvent.ParticipantConnected, participant => { remoteTile(participant); status.textContent = '참가자가 입장했어요.'; });
        room.on(sdk.RoomEvent.ParticipantDisconnected, participant => {
          for (const [track, element] of media) {
            if (element.closest('[data-identity]')?.dataset.identity === participant.identity) detach(track);
          }
          [...select('remote').children].find(el => el.dataset.identity === participant.identity)?.remove();
          status.textContent = '참가자가 화상방에서 나갔어요.';
        });
        room.on(sdk.RoomEvent.Reconnecting, () => { status.textContent = '네트워크를 다시 연결하고 있어요…'; });
        room.on(sdk.RoomEvent.Reconnected, () => { status.textContent = '화상방에 다시 연결됐어요.'; });
        room.on(sdk.RoomEvent.Disconnected, reason => {
          if (current !== session) return;
          if(session.room!==room)return;
          if(session.joined && Date.now()>=session.deadline)return finish(session,meeting);
          clearInterval(session.clock);
          showConnected(false);
          status.textContent = reason === sdk.DisconnectReason.PARTICIPANT_REMOVED
            ? '이 멘토링이 종료됐어요.' : '연결이 끊겼어요. 예약 시간 안에 다시 입장할 수 있어요.';
        });
        await room.connect(pass.serverUrl, pass.token);
        if (current !== session || !panel.isConnected || !dialog.open) {
          await room.disconnect();
          return;
        }
        room.remoteParticipants.forEach(remoteTile);
        session.joined=true;
        showConnected(true);
        status.textContent = room.remoteParticipants.size ? '화상방에 연결됐어요.' : '대화 상대의 입장을 기다리고 있어요.';
        const deadline = session.deadline;
        const updateClock = () => { const left = Math.max(0, Math.ceil((deadline-Date.now())/1000)); panel.querySelector('.video-countdown').textContent = `남은 시간 ${Math.floor(left/60)}분 ${left%60}초 · ${meeting.kind === 'group' ? '소그룹' : '1:1'} 멘토링`; };
        updateClock(); session.clock = setInterval(updateClock, 1000);
        session.timer = setTimeout(() => {
          clearInterval(session.clock);
          void stop(meeting.id).catch(() => {});
          finish(session,meeting);
        }, Math.max(0, deadline - Date.now()));
      } catch (error) {
        await room?.disconnect().catch(() => {});
        if (current === session) status.textContent = room
          ? '화상방에 연결하지 못했어요. 네트워크를 확인하고 다시 시도해주세요.'
          : error.message;
      } finally {
        join.disabled = false;
      }
    };

    function bindMedia(button, label, property, setter) {
      button.onclick = async () => {
        const room = session.room;
        button.disabled = true;
        try {
          const participant = room.localParticipant;
          await participant[setter](!participant[property]);
          if (current !== session) return;
          const enabled = participant[property];
          button.setAttribute('aria-pressed', String(enabled));
          button.textContent = label + (enabled ? ' 끄기' : ' 켜기');
        } catch {
          if (current === session) status.textContent = label + '를 사용할 수 없어요. 브라우저 권한과 기기 설정을 확인해주세요.';
        } finally {
          button.disabled = false;
        }
      };
    }
    bindMedia(camera, '카메라', 'isCameraEnabled', 'setCameraEnabled');
    bindMedia(mic, '마이크', 'isMicrophoneEnabled', 'setMicrophoneEnabled');
    audio.onclick = () => session.room.startAudio().catch(() => {
      status.textContent = '소리를 재생하지 못했어요. 휴대폰의 음량과 브라우저 설정을 확인해주세요.';
    });
    if(end) end.onclick = async () => {
      if (end.disabled || current !== session || !session.joined || getUser()?.uid !== meeting.mentorUid) return;
      if (!window.confirm('모두의 멘토링을 종료할까요?\n참여자 전원이 퇴장하고 다시 입장할 수 없어요. 나만 나가려면 취소 후 ‘나가기’를 눌러 주세요.')) return;
      end.disabled = true;
      end.textContent = '종료 중…';
      try {
        await completeVideoMeeting(meeting.id);
      } catch {
        if(current === session) {
          status.textContent = '멘토링을 종료하지 못했어요. 연결을 확인하고 다시 시도해 주세요.';
          end.disabled = false;
          end.textContent = '멘토링 종료';
        }
        return;
      }
      finish(session,{...meeting,status:'completed'});
      try {
        await callApi('stop',meeting.id,user);
        notify?.('멘토링을 종료했어요.');
      } catch {
        notify?.('예약은 완료됐지만 화상방 연결 종료를 확인하지 못했어요.');
      }
    };
    leave.onclick = () => { disconnect(); closeModal(); };
    reportButton.onclick = () => { disconnect(); report(meeting.id); };
  }

  return { open, refresh, stop };
}
