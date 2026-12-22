// Supabase 연결
const SUPABASE_URL = 'https://viqywtfilrskcsmzamly.supabase.co';
const SUPABASE_KEY = 'sb_publishable_g8GtNG5LHCflC7XxFgHZKA__mkBzsyn';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let statuses = {};
let edits = {}; // { "id|field": content }

async function loadStatuses() {
  const { data, error } = await sb.from('prop_status').select('*');
  if (error) { console.error(error); return; }
  statuses = {};
  (data || []).forEach(row => { statuses[row.id] = row.status; });
}

async function loadEdits() {
  const { data, error } = await sb.from('prop_edits').select('*');
  if (error) { console.error(error); return; }
  edits = {};
  (data || []).forEach(row => { edits[`${row.id}|${row.field}`] = row.content; });
}

async function saveStatus(id, status) {
  statuses[id] = status;
  const { error } = await sb.from('prop_status').upsert({ id, status, updated_at: new Date().toISOString() });
  if (error) console.error(error);
}

async function saveEdit(id, field, content) {
  const key = `${id}|${field}`;
  edits[key] = content;
  const { error } = await sb.from('prop_edits').upsert({ id, field, content, updated_at: new Date().toISOString() });
  if (error) console.error(error);
}

function cycleStatus(id) {
  const order = ['todo', 'ready', 'in', 'out'];
  const current = statuses[id] || 'todo';
  const next = order[(order.indexOf(current) + 1) % order.length];
  saveStatus(id, next);
  renderAll();
}

function statusLabel(s) {
  return { todo: '대기', ready: '준비', in: 'IN', out: 'OUT' }[s] || '대기';
}

function statusClass(s) {
  return s || 'todo';
}

function getEdit(id, field, fallback) {
  return edits[`${id}|${field}`] ?? fallback;
}

function editable(id, field, value) {
  return `<span class="editable" contenteditable="true" data-id="${id}" data-field="${field}" onblur="handleEdit(this)">${value || ''}</span>`;
}

function handleEdit(el) {
  const id = el.dataset.id;
  const field = el.dataset.field;
  const content = el.innerText.trim();
  saveEdit(id, field, content);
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
      <td>${editable(id, 'props', getEdit(id, 'props', r.props))}</td>
      <td>${editable(id, 'scenes', getEdit(id, 'scenes', r.scenes))}</td>
      <td>${editable(id, 'note', getEdit(id, 'note', r.note))}</td>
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
      <td>${editable(id, 'scene', getEdit(id, 'scene', s.scene || ''))}</td>
      <td>${editable(id, 'prop', getEdit(id, 'prop', s.prop))}</td>
      <td>${editable(id, 'inn', getEdit(id, 'inn', s.inn))}</td>
      <td>${editable(id, 'out', getEdit(id, 'out', s.out))}</td>
      <td>${editable(id, 'memo', getEdit(id, 'memo', s.memo || ''))}</td>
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
      <td><strong>${editable(id, 'name', getEdit(id, 'name', m.name))}</strong></td>
      <td>${editable(id, 'scenes', getEdit(id, 'scenes', m.scenes))}</td>
      <td>${editable(id, 'inn', getEdit(id, 'inn', m.inn))}</td>
      <td>${editable(id, 'out', getEdit(id, 'out', m.out))}</td>
      <td>${editable(id, 'note', getEdit(id, 'note', m.note))}</td>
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
      &nbsp; ${editable(id, 'item', getEdit(id, 'item', item))}
    </li>`;
  });
  html += '</ul></div>';
  el.innerHTML = html;
}

function renderMemo() {
  const el = document.getElementById('memo');
  let html = '';
  PROP_DATA.memos.forEach((m, i) => {
    const id = 'memo-' + i;
    html += `<div class="card">
      <h3>${editable(id, 'title', getEdit(id, 'title', m.title))}</h3>
      <p>${editable(id, 'text', getEdit(id, 'text', m.text))}</p>
    </div>`;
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

// 메타 정보 (localStorage 유지)
['showDate', 'showRound', 'propManager'].forEach(id => {
  const el = document.getElementById(id);
  el.value = localStorage.getItem(id) || '';
  el.addEventListener('input', () => localStorage.setItem(id, el.value));
});

// 초기 로드 + 실시간 구독
async function init() {
  try {
    await Promise.all([loadStatuses(), loadEdits()]);
  } catch (e) {
    console.error('load error', e);
  }
  renderAll();

  // Realtime
  sb
    .channel('prop-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prop_status' }, payload => {
      if (payload.new) statuses[payload.new.id] = payload.new.status;
      renderAll();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prop_edits' }, payload => {
      if (payload.new) edits[`${payload.new.id}|${payload.new.field}`] = payload.new.content;
      renderAll();
    })
    .subscribe();
}

init();
