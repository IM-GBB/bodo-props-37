// Supabase 연결
const SUPABASE_URL = 'https://viqywtfilrskcsmzamly.supabase.co';
const SUPABASE_KEY = 'sb_publishable_g8GtNG5LHCflC7XxFgHZKA__mkBzsyn';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let statuses = {};
let edits = {};
let roleProps = {}; // roleId -> [{name, scene, status, innRole, outRole}]
let finalEditors = {};
let roleMemos = {};
let currentSceneToast = null;

const SCENE_OPTIONS = [
  "01 기자회견", "02 재판 직전", "03 법정", "04 연극반", "05 법정",
  "06 잔디밭", "07 법정", "07 〈햄릿〉", "08 징계위원회", "09 신문사",
  "10 유 대리의 회상", "11 잡지사", "12 동아리방", "13 모든 고문", "14 최후의 시간"
];

const ROLE_NAMES = ['정배', '주혁', '돈결', '승욱', '원달', '남자', '여자'];

const DOUBLE_CAST = {
  '정배': ['태호', '준헌'],
  '승욱': ['미옥', '장규'],
  '남자': ['민재', '상준'],
  '여자': ['서아', '나겸']
};

function extractSceneNumbers(sceneStr) {
  if (!sceneStr) return '';
  const matches = sceneStr.match(/\d+/g);
  return matches ? [...new Set(matches)].join(', ') : sceneStr;
}

function getSceneFullName(num) {
  const found = SCENE_OPTIONS.find(s => s.startsWith(num));
  return found || num;
}

function showSceneTooltip(num, event) {
  if (currentSceneToast) {
    currentSceneToast.remove();
    currentSceneToast = null;
  }

  const full = getSceneFullName(num);
  const toast = document.createElement('div');
  toast.textContent = full;
  toast.style.cssText = `
    position: fixed;
    background: #1e293b;
    color: white;
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 0.85rem;
    z-index: 9999;
    pointer-events: none;
    box-shadow: 0 2px 8px rgba(0,0,0,0.2);
  `;
  const rect = event.target.getBoundingClientRect();
  toast.style.left = Math.max(8, rect.left) + 'px';
  toast.style.top = (rect.bottom + 6) + 'px';
  document.body.appendChild(toast);
  currentSceneToast = toast;

  setTimeout(() => {
    if (currentSceneToast === toast) {
      toast.remove();
      currentSceneToast = null;
    }
  }, 1800);
}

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

  // 원본 데이터로 다시 초기화 (원본 소품 복원)
  PROP_DATA.roles.forEach((r, i) => {
    const id = 'role-' + i;
    // 원본 props로 초기화
    roleProps[id] = (r.props || '').split(',').map(p => ({
      name: p.trim(),
      scene: r.scenes || '',
      status: 'todo',
      innRole: '',
      outRole: ''
    })).filter(p => p.name);

    // 저장된 편집이 있으면 그것을 우선 (아래 주석 해제하면 항상 원본 유지)
    // const raw = edits[`${id}|propsJson`];
    // if (raw) {
    //   try { roleProps[id] = JSON.parse(raw); } catch(e) {}
    // }

    roleProps[id] = (roleProps[id] || []).map(p => ({
      name: p.name || '',
      scene: p.scene || '',
      status: p.status || 'todo',
      innRole: p.innRole || '',
      outRole: p.outRole || ''
    }));
    finalEditors[id] = edits[`${id}|finalEditor`] || '';
    roleMemos[id] = edits[`${id}|roleMemo`] || '';
  });
}

async function saveEdit(id, field, content) {
  const key = `${id}|${field}`;
  edits[key] = content;
  const { error } = await sb.from('prop_edits').upsert({ id, field, content, updated_at: new Date().toISOString() });
  if (error) console.error(error);
}

function statusLabel(s) {
  return { todo: '대기', ready: '확인', editing: '수정중', in: 'IN', out: 'OUT' }[s] || '대기';
}

function statusClass(s) {
  return s || 'todo';
}

function showMemoPopup(text) {
  if (!text || !text.trim()) return;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
  overlay.innerHTML = `
    <div class="modal" style="max-width:480px;">
      <h3>메모</h3>
      <div style="white-space:pre-wrap; line-height:1.6;">${text}</div>
      <div style="margin-top:16px; text-align:right;">
        <button onclick="this.closest('.modal-overlay').remove()" style="background:#94a3b8; color:white;">닫기</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

function renderRoles() {
  const el = document.getElementById('roles');
  let html = '<div class="table-wrapper"><table><thead><tr><th>배역</th><th>준비 소품</th><th>관련 장면</th><th>메모</th><th>상태</th><th>최종 수정</th><th></th></tr></thead><tbody>';
  PROP_DATA.roles.forEach((r, i) => {
    const id = 'role-' + i;
    const props = roleProps[id] || [];
    const propsText = props.map(p => p.name).join(', ') || '-';

    const sceneNums = [...new Set(props.flatMap(p => (extractSceneNumbers(p.scene) || '').split(', ').filter(Boolean)))];
    const scenesHtml = sceneNums.length
      ? sceneNums.map(num => {
          const full = getSceneFullName(num);
          return `<span class="scene-num" title="${full}" onclick="showSceneTooltip('${num}', event)">${num}</span>`;
        }).join(', ')
      : '-';

    const memo = roleMemos[id] || '';
    const memoDisplay = memo.trim()
      ? `<span style="color:#3b82f6; cursor:pointer; text-decoration:underline;" onclick="showMemoPopup('${memo.replace(/'/g, "\\'")}')">메모 보기</span>`
      : '-';
    const statusText = props.length ? statusLabel(props[0].status) : '대기';
    const final = finalEditors[id] || '-';

    html += `<tr>
      <td><strong>${r.role}</strong></td>
      <td>${propsText}</td>
      <td>${scenesHtml}</td>
      <td>${memoDisplay}</td>
      <td><span class="status ${statusClass(props[0]?.status || 'todo')}">${statusText}</span></td>
      <td>${final}</td>
      <td><button onclick="openRoleModal('${id}')" style="background:#3b82f6; color:white; border:none; padding:6px 12px; border-radius:6px; cursor:pointer;">수정</button></td>
    </tr>`;
  });
  html += '</tbody></table></div>';
  el.innerHTML = html;
}

function openRoleModal(roleId) {
  const roleIndex = parseInt(roleId.split('-')[1]);
  const roleName = PROP_DATA.roles[roleIndex].role;
  const props = roleProps[roleId] || [];
  const doubles = DOUBLE_CAST[roleName] || [];
  const currentMemo = roleMemos[roleId] || '';

  let modalHtml = `
    <div class="modal-overlay" onclick="if(event.target.classList.contains('modal-overlay')) closeModal()">
      <div class="modal">
        <h3>${roleName} 소품 수정</h3>
        <div id="modal-props">
  `;

  props.forEach((p, idx) => {
    modalHtml += `
      <div style="margin-bottom:12px; padding:8px; background:#f8fafc; border-radius:6px;">
        <input placeholder="소품명" value="${p.name}" data-idx="${idx}" data-field="name">
        <select data-idx="${idx}" data-field="scene">
          <option value="">장면 선택</option>
          ${SCENE_OPTIONS.map(s => `<option ${p.scene===s?'selected':''}>${s}</option>`).join('')}
        </select>
        <div style="display:flex; gap:8px; margin-top:4px;">
          <select data-idx="${idx}" data-field="innRole" style="flex:1;">
            <option value="">반입 담당</option>
            ${ROLE_NAMES.map(rn => `<option ${p.innRole===rn?'selected':''}>${rn}</option>`).join('')}
          </select>
          <select data-idx="${idx}" data-field="outRole" style="flex:1;">
            <option value="">회수 담당</option>
            <option value="회수 없음" ${p.outRole==='회수 없음'?'selected':''}>회수 없음</option>
            ${ROLE_NAMES.map(rn => `<option ${p.outRole===rn?'selected':''}>${rn}</option>`).join('')}
          </select>
        </div>
        <select data-idx="${idx}" data-field="status" style="margin-top:4px;">
          <option value="todo" ${p.status==='todo'?'selected':''}>대기</option>
          <option value="ready" ${p.status==='ready'?'selected':''}>확인</option>
          <option value="editing" ${p.status==='editing'?'selected':''}>수정중</option>
        </select>
      </div>
    `;
  });

  modalHtml += `</div>
        <button onclick="addPropInModal('${roleId}')" style="background:#10b981; color:white;">+소품 추가</button>
        <hr style="margin:16px 0;">
        <div><strong>메모</strong></div>
        <textarea id="role-memo-input" placeholder="이 배역 전체 메모 (선택)" style="width:100%; min-height:80px; padding:8px; border:1px solid #e2e8f0; border-radius:6px; margin-bottom:12px;">${currentMemo}</textarea>
        <div><strong>최종 수정자</strong></div>
  `;

  if (doubles.length) {
    doubles.forEach(name => {
      modalHtml += `<button onclick="setFinalEditor('${roleId}', '${name}')" style="background:#e2e8f0; color:#1e293b; margin:4px 4px 0 0;">${name}</button>`;
    });
  } else {
    modalHtml += `<div style="color:#64748b; font-size:0.85rem;">더블 캐스트 아님</div>`;
  }

  modalHtml += `
        <div style="margin-top:16px;">
          <button onclick="saveRoleFromModal('${roleId}')" style="background:#3b82f6; color:white;">저장</button>
          <button onclick="closeModal()" style="background:#94a3b8; color:white;">취소</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('modal-container').innerHTML = modalHtml;
}

function closeModal() {
  document.getElementById('modal-container').innerHTML = '';
}

function addPropInModal(roleId) {
  if (!roleProps[roleId]) roleProps[roleId] = [];
  roleProps[roleId].push({ name: '', scene: '', status: 'todo', innRole: '', outRole: '' });
  openRoleModal(roleId);
}

function setFinalEditor(roleId, name) {
  finalEditors[roleId] = name;
  saveEdit(roleId, 'finalEditor', name);
  closeModal();
  openRoleModal(roleId);
}

async function saveRoleFromModal(roleId) {
  const modal = document.querySelector('.modal');
  if (!modal) return;
  const inputs = modal.querySelectorAll('[data-idx]');
  const newProps = [];
  const indices = [...new Set(Array.from(inputs).map(i => i.dataset.idx))];
  indices.forEach(idx => {
    const name = modal.querySelector(`[data-idx="${idx}"][data-field="name"]`)?.value || '';
    const scene = modal.querySelector(`[data-idx="${idx}"][data-field="scene"]`)?.value || '';
    const innRole = modal.querySelector(`[data-idx="${idx}"][data-field="innRole"]`)?.value || '';
    const outRole = modal.querySelector(`[data-idx="${idx}"][data-field="outRole"]`)?.value || '';
    const status = modal.querySelector(`[data-idx="${idx}"][data-field="status"]`)?.value || 'todo';
    if (name.trim()) newProps.push({ name: name.trim(), scene, innRole, outRole, status });
  });
  roleProps[roleId] = newProps;

  const memoInput = document.getElementById('role-memo-input');
  const memo = memoInput ? memoInput.value.trim() : '';
  roleMemos[roleId] = memo;

  await saveEdit(roleId, 'propsJson', JSON.stringify(newProps));
  await saveEdit(roleId, 'roleMemo', memo);
  closeModal();
  renderAll();
}

function renderScenes() {
  const el = document.getElementById('scenes');
  let html = '<div class="table-wrapper"><table><thead><tr><th>장면</th><th>소품</th><th>IN 반입</th><th>OUT 회수</th><th>상태</th></tr></thead><tbody>';

  // 장면을 01부터 14까지 고정 순서로 돌리며, 각 장면 아래에 해당 소품만 한 줄씩 표시
  SCENE_OPTIONS.forEach(sceneName => {
    const propsForScene = [];
    Object.entries(roleProps).forEach(([roleId, props]) => {
      props.forEach(p => {
        if (p.scene === sceneName && p.name) {
          propsForScene.push(p);
        }
      });
    });

    if (propsForScene.length > 0) {
      propsForScene.forEach((p, idx) => {
        const inn = p.innRole || '-';
        const out = p.outRole || '-';
        html += `<tr>
          <td>${idx === 0 ? sceneName : ''}</td>
          <td>${p.name}</td>
          <td>${inn}</td>
          <td>${out}</td>
          <td><span class="status ${statusClass(p.status)}">${statusLabel(p.status)}</span></td>
        </tr>`;
      });
    } else {
      // 소품이 없는 장면도 고정으로 한 줄 표시
      html += `<tr>
        <td>${sceneName}</td>
        <td style="color:#94a3b8;">-</td>
        <td>-</td>
        <td>-</td>
        <td>-</td>
      </tr>`;
    }
  });

  html += '</tbody></table></div>';
  el.innerHTML = html;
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
      if (payload.new) {
        if (payload.new.field === 'propsJson') {
          try { roleProps[payload.new.id] = JSON.parse(payload.new.content); } catch(e) {}
        }
        if (payload.new.field === 'finalEditor') {
          finalEditors[payload.new.id] = payload.new.content;
        }
        if (payload.new.field === 'roleMemo') {
          roleMemos[payload.new.id] = payload.new.content;
        }
      }
      renderAll();
    })
    .subscribe();
}

init();
