const platform = '(?:카카오톡|카톡|인스타(?:그램)?|텔레그램|디스코드|오픈채팅|kakao(?:talk)?|instagram|telegram|discord|snapchat)';
const exchange = '(?:아이디|계정|친추|친구추가|디엠|메시지줘|연락줘|알려줘|보내줘|추가해|검색해|팔로우|id|dm|메신저)';
const platformRequest = new RegExp(platform + '.{0,16}' + exchange + '|' + exchange + '.{0,16}' + platform, 'iu');
const obviousContact = /(?:https?:\/\/|www\.|(?:[\w.+-]+@[\w.-]+\.[a-z]{2,})|(?:^|[\s:：])@[\w.]|(?:open\.kakao\.com|instagram\.com|discord\.(?:gg|com)|t\.me)\/)/iu;
const phone = /(?:^|\D)(?:01[016789]|02|0[3-6][1-5]|070|050\d)[ .()–—-]*\d{3,4}[ .()–—-]*\d{4}(?!\d)/u;
const compactPhone = /(?:^|\D)01[016789](?:[^\p{L}\p{N}]*\d){7,8}(?!\d)/u;

export const contactWarning = '전화번호, SNS 계정이나 외부 링크를 지운 뒤 다시 보내주세요.';

export function containsContact(value) {
  const text = String(value ?? '').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/gu,'');
  const compact = text.replace(/[\s·._-]/gu, '');
  return obviousContact.test(text) || phone.test(text) || compactPhone.test(text) || platformRequest.test(compact);
}

export function watchSharedText(form, alert) {
  const fields = [...form.querySelectorAll('textarea:not([data-private]), input[data-shared]')];
  const button = form.querySelector('button[type="submit"]');
  function update() {
    const blocked = fields.some(field => containsContact(field.value));
    alert.textContent = blocked ? contactWarning : '';
    if (button) button.disabled = blocked;
  }
  fields.forEach(field => field.addEventListener('input',update));
  form.addEventListener('reset', () => queueMicrotask(update));
  update();
}

export function reportLabel(status) {
  return { open:'접수', reviewing:'검토 중', reviewed:'처리 완료' }[status] || '접수';
}
