const example = '이 책의 어떤 장면이 기억에 남았는지, 그 장면이 내 경험과 어떻게 이어졌는지 써보세요.';

export function outline(values) {
  const book = values.lifeBook.trim();
  const reason = values.lifeReason.trim();
  const experience = values.experience.trim();
  if (!book || !reason || !experience) throw Error('인생책, 책이 남긴 것, 나의 경험을 먼저 적어주세요.');
  const paragraphs = ['제 이야기를 열어준 책은 『' + book + '』입니다.', reason, '이 책을 떠올리게 하는 제 경험이 있습니다.', experience];
  return paragraphs.join('\n\n');
}

export function installMentorWriting(form, containsContact) {
  const host = form.querySelector('.mentor-writing');
  if (!host) return;
  host.innerHTML = '<details><summary>소개 글 작성 도우미</summary><p>' + example + '</p>' +
    '<p>입력한 문장을 순서대로 모아 초안으로 만들어요.</p><div class="actions">' +
    '<button type="button" class="btn" data-draft="preview">초안 미리보기</button>' +
    '<button type="button" class="btn" data-draft="apply" hidden>소개 칸에 넣기</button></div>' +
    '<label class="field" data-preview hidden><span>수정할 수 있는 초안</span><textarea rows="6" maxlength="600" data-draft="text"></textarea></label>' +
    '<p class="form-error" role="status"></p></details>';
  const preview = host.querySelector('[data-preview]');
  const draft = host.querySelector('[data-draft="text"]');
  const apply = host.querySelector('[data-draft="apply"]');
  const status = host.querySelector('[role="status"]');
  host.querySelector('[data-draft="preview"]').onclick = () => {
    try {
      const values = Object.fromEntries(['lifeBook','lifeReason','experience'].map(key => [key, form.elements[key].value]));
      const generated = outline(values);
      if (containsContact(generated)) throw Error('초안에 포함된 연락처·SNS 계정·외부 링크를 지워주세요.');
      draft.value = generated;
      apply.hidden = false;
      preview.hidden = false;
      status.textContent = generated.length > 600 ? '소개 칸은 600자까지예요. 초안을 줄여주세요.' : '';
      draft.focus();
    } catch (error) { status.textContent = error.message; }
  };
  apply.onclick = () => {
    const next = draft.value.trim();
    if (!next || next.length > 600 || containsContact(next)) {
      status.textContent = '연락처·외부 링크 없이 600자 이내의 소개를 적어주세요.';
      return;
    }
    const intro = form.elements.intro;
    if (intro.value.trim() && !confirm('현재 소개 글을 이 초안으로 바꿀까요?')) return;
    intro.value = next;
    intro.focus();
    status.textContent = '소개 칸에 넣었어요. 제출 전에 다듬을 수 있어요.';
  };
}
