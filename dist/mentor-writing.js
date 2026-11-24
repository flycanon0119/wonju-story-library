const corrections = [
  ['몇일','며칠'], ['몇칠','며칠'], ['역활','역할'], ['설겆이','설거지'],
  ['깨끗히','깨끗이'], ['오랫만','오랜만']
];
const particles = '(?:으로부터|으로는|으로도|이라고|이라서|이라면|까지|부터|처럼|보다|마다|에는|에서|에게|으로|이랑|와|과|을|를|은|는|이|가|에|도|만|의|로|랑|요)*';
const rules = corrections.map(([original, replacement]) => ({
  pattern: new RegExp('(?<![\\p{L}\\p{N}])' + original + '(?=' + particles + '(?![\\p{L}\\p{N}]))', 'gu'),
  replacement
}));

export function splitParagraphs(text) {
  return text.split(/(\r?\n[ \t]*\r?\n(?:[ \t]*\r?\n)*)/);
}

export function spellingSuggestions(text) {
  return rules.flatMap(({ pattern, replacement }) =>
    [...text.matchAll(pattern)].map(match => ({ original:match[0], replacement, index:match.index }))
  ).sort((a,b) => a.index - b.index);
}

export function installMentorWriting(form) {
  const host = form.querySelector('.mentor-writing');
  const intro = form.elements.intro;
  if (!host || !intro) return;
  intro.spellcheck = true;
  intro.lang = 'ko';
  host.innerHTML = '<details><summary>소개 글 작성 도우미</summary>' +
    '<p>직접 쓴 소개 글을 빈 줄로 나누면 문단 순서를 바꿀 수 있어요.</p>' +
    '<div class="mentor-paragraphs"></div><button type="button" class="btn" data-spelling>기본 맞춤법 검사</button>' +
    '<p class="form-error" role="status"></p><ul class="mentor-spelling"></ul></details>';
  const details = host.querySelector('details');
  const paragraphs = host.querySelector('.mentor-paragraphs');
  const suggestions = host.querySelector('.mentor-spelling');
  const status = host.querySelector('[role="status"]');
  const check = host.querySelector('[data-spelling]');
  let checked = false;

  function drawParagraphs(focusIndex, step) {
    const parts = splitParagraphs(intro.value);
    const indexes = parts.flatMap((part,index) => index % 2 === 0 && part.trim() ? [index] : []);
    paragraphs.replaceChildren();
    check.disabled = !intro.value.trim();
    if (indexes.length < 2) return;
    const list = document.createElement('ol');
    list.className = 'mentor-paragraph-list';
    indexes.forEach((index, order) => {
      const row = document.createElement('li');
      const excerpt = document.createElement('span');
      excerpt.className = 'mentor-paragraph-excerpt';
      excerpt.textContent = parts[index].trim();
      row.append(excerpt);
      const controls = document.createElement('div');
      controls.className = 'mentor-paragraph-controls';
      for (const direction of [-1, 1]) {
        const button = document.createElement('button');
        const next = indexes[order + direction];
        button.type = 'button';
        button.className = 'btn';
        button.textContent = direction < 0 ? '위로' : '아래로';
        button.setAttribute('aria-label', (order + 1) + '번 문단 ' + button.textContent);
        button.disabled = next === undefined;
        button.onclick = () => {
          [parts[index],parts[next]] = [parts[next],parts[index]];
          intro.value = parts.join('');
          intro.dispatchEvent(new Event('input',{bubbles:true}));
          drawParagraphs(order + direction,direction);
          if (checked) runSpellcheck();
          else status.textContent = '문단 순서를 바꿨어요.';
        };
        controls.append(button);
      }
      row.append(controls);
      list.append(row);
    });
    paragraphs.append(list);
    if (focusIndex !== undefined) {
      const buttons = list.children[focusIndex].querySelectorAll('button');
      const preferred = buttons[step < 0 ? 0 : 1];
      (preferred.disabled ? buttons[step < 0 ? 1 : 0] : preferred).focus({ preventScroll:true });
    }
  }

  function runSpellcheck() {
    checked = true;
    const before = intro.value;
    const matches = spellingSuggestions(before);
    suggestions.replaceChildren();
    status.textContent = matches.length ? '교정할 항목을 골라주세요.' : '기본 검사에서 찾은 항목이 없어요.';
    for (const match of matches) {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = match.original + ' → ' + match.replacement;
      const button = document.createElement('button');
      button.className = 'btn';
      button.type = 'button';
      button.textContent = '적용';
      button.setAttribute('aria-label', match.original + '을 ' + match.replacement + '로 바꾸기');
      button.onclick = () => {
        if (intro.value !== before) { runSpellcheck(); return; }
        intro.setRangeText(match.replacement, match.index, match.index + match.original.length);
        intro.dispatchEvent(new Event('input',{bubbles:true}));
        drawParagraphs();
        runSpellcheck();
        (suggestions.querySelector('button') || check).focus({ preventScroll:true });
      };
      row.append(label, button);
      suggestions.append(row);
    }
  }

  check.onclick = runSpellcheck;
  details.addEventListener('toggle', () => { if (details.open) drawParagraphs(); });
  intro.addEventListener('input', () => {
    drawParagraphs();
    if (checked) {
      checked = false;
      suggestions.replaceChildren();
      status.textContent = '글을 수정했어요. 다시 검사할 수 있어요.';
    } else status.textContent = '';
  });
  drawParagraphs();
}
