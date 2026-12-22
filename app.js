// Supabase 연결
const SUPABASE_URL = 'https://viqywtfilrskcsmzamly.supabase.co';
const SUPABASE_KEY = 'sb_publishable_g8GtNG5LHCflC7XxFgHZKA__mkBzsyn';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let statuses = {};
let edits = {};
let roleProps = {}; // roleId -> [{name, scene, note, status}]

const SCENE_OPTIONS = [
  "01 기자회견", "02 재판 직전", "03 법정", "04 연극반", "05 법정",
  "06 잔디밭", "07 법정", "07 〈햄릿〉", "08 징계위원회", "09 신문사",
  "10 유 대리의 회상", "11 잡지사", "12 동아리방", "13 모든 고문", "14 최후의 시간"
];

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
  // role props JSON 로드
  PROP_DATA.roles.forEach((r, i) => {
    const id = 'role-' + i;
    const raw = edits[`${id}|propsJson`];
    if (raw) {
      try { roleProps[id] = JSON.parse(raw); } catch(e) { roleProps[id] = []; }
    } else {
      // 기본 데이터를 초기화
      roleProps[id] = (r.props || '').split(',').map(p => ({
        name: p.trim(),
        scene: r.scenes || '',
        note: r.note || '',
        status: 'todo'
      })).filter(p => p.name);
    }
  });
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
  statuses[id] = next;
  saveStatus(id, next);
  renderAll();
}

async function saveStatus(id, status) {
  const { error } = await sb.from('prop_status').upsert({ id, status, updated_at: new Date().toISOString() });
  if (error) console.error(error);
}

function statusLabel(s) {
  return { todo: '대기', ready: '확인', editing: '수정중', in: 'IN', out: 'OUT' }[s] || '대기';
}

function statusClass(s) {
  return s || 'todo';
}

// 배역 카드 렌더링
function renderRoles() {
  const el = document.getElementById('roles');
  let html = '<div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap:16px;">';
  PROP_DATA.roles.forEach((r, i) => {
    const id = 'role-' + i;
    const props = roleProps[id] || [];
    html += `
      <div style="background:white; border:1px solid #e2e8f0; border-radius:12px; padding:16px; box-shadow:0 1px 3px rgba(0,0,0,0.06);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <h3 style="margin:0; font-size:1.2rem; color:#0f172a;">${r.role}</h3>
          <button onclick="openRoleEditor('${id}')" style="background:#3b82f6; color:white; border:none; padding:6px 12px; border-radius:6px; cursor:pointer; font-size:0.85rem;">수정</button>
        </div>
        <div style="font-size:0.9rem;">
          ${props.map(p => `
            <div style="padding:6px 0; border-bottom:1px solid #f1f5f9;">
              <strong>${p.name}</strong>
              ${p.scene ? `<span style="color:#3b82f6; font-size:0.8rem; margin-left:6px;">(${p.scene})</span>` : ''}
              ${p.note ? `<div style="color:#64748b; font-size:0.8rem;">${p.note}</div>` : ''}
              <span class="status ${statusClass(p.status)}" style="margin-left:8px;">${statusLabel(p.status)}</span>
            </div>
          `).join('') || '<div style="color:#94a3b8;">소품 없음</div>'}
        </div>
      </div>
    `;
  });
  html += '</div>';
  el.innerHTML = html;
}

// 수정 모달 (간단한 팝업 대신 prompt로 우선 구현)
function openRoleEditor(roleId) {
  const props = roleProps[roleId] || [];
  let formHtml = `<div id="editor-${roleId}" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; margin-top:12px;">`;
  formHtml += `<h4 style="margin:0 0 8px;">소품 수정</h4>`;
  props.forEach((p, idx) => {
    formHtml += `
      <div style="margin-bottom:10px; padding:8px; background:white; border-radius:6px;">
        <input placeholder="소품명" value="${p.name}" data-idx="${idx}" data-field="name" style="width:100%; margin-bottom:4px; padding:4px;">
        <select data-idx="${idx}" data-field="scene" style="width:100%; margin-bottom:4px; padding:4px;">
          <option value="">장면 선택</option>
          ${SCENE_OPTIONS.map(s => `<option ${p.scene===s?'selected':''}>${s}</option>`).join('')}
        </select>
        <input placeholder="비고 (선택)" value="${p.note||''}" data-idx="${idx}" data-field="note" style="width:100%; margin-bottom:4px; padding:4px;">
        <select data-idx="${idx}" data-field="status" style="width:100%; padding:4px;">
          <option value="todo" ${p.status==='todo'?'selected':''}>대기</option>
          <option value="ready" ${p.status==='ready'?'selected':''}>확인</option>
          <option value="editing" ${p.status==='editing'?'selected':''}>수정중</option>
        </select>
      </div>
    `;
  });
  formHtml += `
    <button onclick="addProp('${roleId}')" style="background:#10b981; color:white; border:none; padding:6px 12px; border-radius:6px; margin-right:8px;">+소품 추가</button>
    <button onclick="saveRoleProps('${roleId}')" style="background:#3b82f6; color:white; border:none; padding:6px 12px; border-radius:6px;">저장</button>
    <button onclick="document.getElementById('editor-${roleId}').remove()" style="background:#94a3b8; color:white; border:none; padding:6px 12px; border-radius:6px; margin-left:8px;">취소</button>
  </div>`;
  const card = document.querySelector(`[onclick="openRoleEditor('${roleId}')"]`).closest('div');
  card.insertAdjacentHTML('beforeend', formHtml);
}

function addProp(roleId) {
  if (!roleProps[roleId]) roleProps[roleId] = [];
  roleProps[roleId].push({ name: '', scene: '', note: '', status: 'todo' });
  renderRoles();
  openRoleEditor(roleId);
}

async function saveRoleProps(roleId) {
  const editor = document.getElementById(`editor-${roleId}`);
  if (!editor) return;
  const inputs = editor.querySelectorAll('[data-idx]');
  const newProps = [];
  const maxIdx = Math.max(...Array.from(inputs).map(i => parseInt(i.dataset.idx)));
  for (let i = 0; i <= maxIdx; i++) {
    const name = editor.querySelector(`[data-idx="${i}"][data-field="name"]`)?.value || '';
    const scene = editor.querySelector(`[data-idx="${i}"][data-field="scene"]`)?.value || '';
    const note = editor.querySelector(`[data-idx="${i}"][data-field="note"]`)?.value || '';
    const status = editor.querySelector(`[data-idx="${i}"][data-field="status"]`)?.value || 'todo';
    if (name.trim()) newProps.push({ name: name.trim(), scene, note, status });
  }
  roleProps[roleId] = newProps;
  await saveEdit(roleId, 'propsJson', JSON.stringify(newProps));
  renderAll();
}

// 장면별 인아웃 (기본 + 배역에서 선택된 소품 반영)
function renderScenes() {
  const el = document.getElementById('scenes');
  let html = '<table><thead><tr><th>장면</th><th>소품</th><th>IN 반입</th><th>OUT 회수</th><th>메모</th><th>상태</th></tr></thead><tbody>';

  // 기본 데이터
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

  // 배역별에서 추가된 소품 반영
  Object.entries(roleProps).forEach(([roleId, props]) => {
    props.forEach(p => {
      if (p.scene && p.name) {
        html += `<tr style="background:#f0fdf4;">
          <td>${p.scene}</td>
          <td>${p.name} <span style="color:#64748b;font-size:0.8rem;">(배역 추가)</span></td>
          <td>-</td>
          <td>-</td>
          <td>${p.note || ''}</td>
          <td><span class="status ${statusClass(p.status)}">${statusLabel(p.status)}</span></td>
        </tr>`;
      }
    });
  });

  html += '</tbody></table>';
  el.innerHTML = html;
}

function renderAll() {
  renderRoles();
  renderScenes();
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

['showDate', 'showRound', 'propManager'].forEach(id => {
  const el = document.getElementById(id);
  el.value = localStorage.getItem(id) || '';
  el.addEventListener('input', () => localStorage.setItem(id, el.value));
});

async function init() {
  try {
    await Promise.all([loadStatuses(), loadEdits()]);
  } catch (e) {
    console.error('load error', e);
  }
  renderAll();

  sb
    .channel('prop-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prop_status' }, payload => {
      if (payload.new) statuses[payload.new.id] = payload.new.status;
      renderAll();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prop_edits' }, payload => {
      if (payload.new && payload.new.field === 'propsJson') {
        try { roleProps[payload.new.id] = JSON.parse(payload.new.content); } catch(e) {}
      }
      renderAll();
    })
    .subscribe();
}

init();
