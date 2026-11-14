export function createVideoMeeting({ openModal, closeModal, getUser, report, escape }) {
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
    clearTimeout(session.timer);
    void session.room?.disconnect().catch(() => {});
  }

  async function stop(id) {
    await callApi('stop', id);
  }

  function refresh(user, meetings) {
    const session = current;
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
    if (!user?.emailVerified || meeting?.status !== 'confirmed' || ![meeting.mentorUid, meeting.menteeUid].includes(user.uid)) return;
    disconnect();
    openModal('화상 멘토링', '<section class="modal-body video-meeting">' +
      '<p class="video-time">' + escape(meeting.slotLabel) + '</p>' +
      '<div class="video-stage" hidden><div class="video-tile"><span>대화 상대</span><div data-video="remote"></div></div>' +
      '<div class="video-tile"><span>내 화면</span><div data-video="local"></div></div></div>' +
      '<p class="video-status" role="status" aria-live="polite">예약 시간 5분 전부터 입장할 수 있어요. 카메라와 마이크는 입장 후 켤 수 있어요.</p>' +
      '<div class="video-controls"><button class="btn primary" type="button" data-video="join">화상방 입장</button>' +
      '<button class="btn" type="button" data-video="camera" aria-pressed="false" hidden>카메라 켜기</button>' +
      '<button class="btn" type="button" data-video="mic" aria-pressed="false" hidden>마이크 켜기</button>' +
      '<button class="btn" type="button" data-video="audio" hidden>상대 소리 듣기</button>' +
      '<button class="btn" type="button" data-video="report" hidden>나가기 및 신고</button>' +
      '<button class="btn" type="button" data-video="leave" hidden>나가기</button></div></section>', true);
    const panel = dialog.querySelector('.video-meeting');
    const select = name => panel.querySelector('[data-video="' + name + '"]');
    const join = select('join'), camera = select('camera'), mic = select('mic'), audio = select('audio');
    const leave = select('leave'), reportButton = select('report');
    const stage = panel.querySelector('.video-stage'), status = panel.querySelector('.video-status');
    const media = new Map();
    const session = { id: meeting.id, uid: user.uid, panel, room: null, timer: null };
    current = session;

    function showConnected(connected) {
      stage.hidden = !connected;
      join.hidden = connected;
      for (const button of [camera, mic, reportButton, leave]) button.hidden = !connected;
      audio.hidden = !connected || session.room.canPlaybackAudio;
      if (!connected) {
        for (const track of media.keys()) detach(track);
        for (const [button, label] of [[camera, '카메라'], [mic, '마이크']]) {
          button.setAttribute('aria-pressed', 'false');
          button.textContent = label + ' 켜기';
        }
      }
    }

    function attach(track, target) {
      detach(track);
      const element = track.attach();
      element.autoplay = true;
      if (element instanceof HTMLVideoElement) {
        element.playsInline = true;
        element.muted = target === 'local';
      }
      select(target).append(element);
      media.set(track, element);
    }

    function detach(track) {
      const element = media.get(track);
      if (!element) return;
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
        if (!sdk.isBrowserSupported()) throw Error('이 브라우저에서는 화상 통화를 지원하지 않아요. Safari 또는 Chrome으로 열어주세요.');
        room = new sdk.Room({ adaptiveStream: true });
        session.room = room;
        room.on(sdk.RoomEvent.TrackSubscribed, track => attach(track, 'remote'));
        room.on(sdk.RoomEvent.TrackUnsubscribed, detach);
        room.on(sdk.RoomEvent.LocalTrackPublished, publication => {
          if (publication.track?.kind === 'video') attach(publication.track, 'local');
        });
        room.on(sdk.RoomEvent.LocalTrackUnpublished, publication => detach(publication.track));
        room.on(sdk.RoomEvent.AudioPlaybackStatusChanged, () => { audio.hidden = room.canPlaybackAudio || join.hidden === false; });
        room.on(sdk.RoomEvent.ParticipantConnected, () => { status.textContent = '대화 상대가 입장했어요.'; });
        room.on(sdk.RoomEvent.ParticipantDisconnected, () => {
          for (const [track, element] of media) {
            if (select('remote').contains(element)) detach(track);
          }
          status.textContent = '대화 상대가 화상방에서 나갔어요.';
        });
        room.on(sdk.RoomEvent.Reconnecting, () => { status.textContent = '네트워크를 다시 연결하고 있어요…'; });
        room.on(sdk.RoomEvent.Reconnected, () => { status.textContent = '화상방에 다시 연결됐어요.'; });
        room.on(sdk.RoomEvent.Disconnected, reason => {
          if (current !== session) return;
          clearTimeout(session.timer);
          showConnected(false);
          status.textContent = reason === sdk.DisconnectReason.PARTICIPANT_REMOVED
            ? '이 만남이 종료됐어요.' : '연결이 끊겼어요. 예약 시간 안에 다시 입장할 수 있어요.';
        });
        await room.connect(pass.serverUrl, pass.token);
        if (current !== session || !panel.isConnected || !dialog.open) {
          await room.disconnect();
          return;
        }
        showConnected(true);
        status.textContent = room.remoteParticipants.size ? '화상방에 연결됐어요.' : '대화 상대의 입장을 기다리고 있어요.';
        session.timer = setTimeout(() => {
          void room.disconnect().finally(() => {
            if (current === session) status.textContent = '예약 시간이 끝났어요.';
          });
        }, Math.max(0, pass.validForMs));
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
    leave.onclick = () => { disconnect(); closeModal(); };
    reportButton.onclick = () => { disconnect(); report(meeting.id); };
  }

  return { open, refresh, stop };
}
