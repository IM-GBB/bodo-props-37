// 간단한 상태 관리 (localStorage)
const STATUS_KEY = 'bodo_props_status_v1';
let statuses = JSON.parse(localStorage.getItem(STATUS_KEY) || '{}');

function saveStatus() {
  localStorage.setItem(STATUS_KEY, JSON.stringify(statuses));
}

function cycleStatus(id) {
  const order = ['todo', 'ready', 'in', 'out'];
  const current = statuses[id] || 'todo';
  const next = order[(order.indexOf(current) + 1) % order.length];
  statuses[id] = next;
  saveStatus();
  renderAll();
}

function statusLabel(s) {
  return { todo: '대기', ready: '준비', in: 'IN', out: 'OUT' }[s] || '대기';
}

function statusClass(s) {
  return s || 'todo';
}

// 렌더링
function renderRoles() {
  const el = document.getElementById('roles');
  let html = '<table><thead><tr><th>배역</th><th>준비 소품</th><th>관련 장면</th><th>비고</th><th>상태</th></tr></thead><tbody>';
  PROP_DATA.roles.forEach((r, i) => {
    const id = 'role-' + i;
    const st = statuses[id] || 'todo';
    html += `<tr>
      <td><strong>${r.role}</strong></td>
      <td>${r.props}</td>
      <td>${r.scenes}</td>
      <td>${r.note}</td>
      <td><span class="status ${statusClass(st)}" onclick="cycleStatus('${id}')">${statusLabel(st)}</span></td>
    </tr>`;
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

function renderScenes() {
  const el = document.getElementById('scenes');
  let html = '<table><thead><tr><th>장면</th><th>소품</th><th>IN 반입</th><th>OUT 회수</th><th>메모</th><th>상태</th></tr></thead><tbody>';
  PROP_DATA.scenes.forEach((s, i) => {
    const id = 'scene-' + i;
    const st = statuses[id] || 'todo';
    html += `<tr>
      <td>${s.scene || ''}</td>
      <td>${s.prop}</td>
      <td>${s.inn}</td>
      <td>${s.out}</td>
      <td>${s.memo || ''}</td>
      <td><span class="status ${statusClass(st)}" onclick="cycleStatus('${id}')">${statusLabel(st)}</span></td>
    </tr>`;
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

function renderMaster() {
  const el = document.getElementById('master');
  let html = '<table><thead><tr><th>소품</th><th>장면</th><th>반입</th><th>회수</th><th>비고</th><th>상태</th></tr></thead><tbody>';
  PROP_DATA.master.forEach((m, i) => {
    const id = 'master-' + i;
    const st = statuses[id] || 'todo';
    html += `<tr>
      <td><strong>${m.name}</strong></td>
      <td>${m.scenes}</td>
      <td>${m.inn}</td>
      <td>${m.out}</td>
      <td>${m.note}</td>
      <td><span class="status ${statusClass(st)}" onclick="cycleStatus('${id}')">${statusLabel(st)}</span></td>
    </tr>`;
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

function renderPost() {
  const el = document.getElementById('post');
  let html = '<div class="card"><h3>종연 후 필수 확인</h3><ul>';
  PROP_DATA.post.forEach((item, i) => {
    const id = 'post-' + i;
    const st = statuses[id] || 'todo';
    html += `<li style="margin:8px 0;">
      <span class="status ${statusClass(st)}" onclick="cycleStatus('${id}')">${statusLabel(st)}</span>
      &nbsp; ${item}
    </li>`;
  });
  html += '</ul></div>';
  el.innerHTML = html;
}

function renderMemo() {
  const el = document.getElementById('memo');
  let html = '';
  PROP_DATA.memos.forEach(m => {
    html += `<div class="card"><h3>${m.title}</h3><p>${m.text}</p></div>`;
  });
  el.innerHTML = html;
}

function renderAll() {
  renderRoles();
  renderScenes();
  renderMaster();
  renderPost();
  renderMemo();
}

// 탭 전환
document.querySelectorAll('nav button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

// 메타 정보 저장
['showDate', 'showRound', 'propManager'].forEach(id => {
  const el = document.getElementById(id);
  el.value = localStorage.getItem(id) || '';
  el.addEventListener('input', () => localStorage.setItem(id, el.value));
});

renderAll();
