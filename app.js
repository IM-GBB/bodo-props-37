// Supabase 연결
const SUPABASE_URL = 'https://viqywtfilrskcsmzamly.supabase.co';
const SUPABASE_KEY = 'sb_publishable_g8GtNG5LHCflC7XxFgHZKA__mkBzsyn';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let statuses = {};
let edits = {};
let roleProps = {};
let finalEditors = {};
let roleMemos = {};
let currentSceneToast = null;
let pendingFinalEditor = {};
let savedScrollY = 0;

// 공연 체크
let currentShow = '리허설';
let checkStatuses = {};
let selectedCheckRole = null;

const SHOWS = ['리허설', '9일 첫공', '9일 막공', '10일 첫공', '10일 막공'];

const SCENE_OPTIONS = [
  "01 기자회견", "02 재판 직전", "03 법정", "04 연극반", "05 법정",
  "06 잔디밭", "07 법정", "08 신문사", "09 잡지사", "10 동아리방",
  "11 모든 고문", "12 최후의 시간"
];

const ROLE_NAMES = ['정배', '주혁', '돈결', '승욱', '원달', '남자', '여자'];

const DOUBLE_CAST = {
  '정배': ['태호', '준헌'],
  '승욱': ['미옥', '장규'],
  '남자': ['민재', '상준'],
  '여자': ['서아', '나겸'],
  '원달': ['승연', '경태']
};

const ACCENT = '#6d5efc';

// 문의사항
let inquiries = [];
let inquiryPage = 1;
const INQUIRY_PER_PAGE = 10;

function lockBodyScroll() {
  savedScrollY = window.scrollY;
  document.body.style.overflow = 'hidden';
  document.body.style.position = 'fixed';
  document.body.style.width = '100%';
  document.body.style.top = `-${savedScrollY}px`;
}

function unlockBodyScroll() {
  document.body.style.overflow = '';
  document.body.style.position = '';
  document.body.style.width = '';
  document.body.style.top = '';
  window.scrollTo(0, savedScrollY);
}

function extractSceneNumbers(sceneStr) {
  if (!sceneStr) return '';
  const matches = sceneStr.match(/\d+/g);
  return matches ? [...new Set(matches)].join(', ') : sceneStr;
}

function getSceneFullName(num) {
  const found = SCENE_OPTIONS.find(s => s.startsWith(num));
  return found || num;
}

function formatSceneCell(sceneName) {
  if (!sceneName) return '';
  const match = sceneName.match(/^(\d+)\s*(.*)$/);
  if (match) {
    const num = match[1];
    const text = match[2] || '';
    return `<span style="display:inline-flex; align-items:center; width:100%;"><span style="text-align:left; min-width:2.2em; font-weight:600;">${num}</span><span style="flex:1; text-align:center;">${text}</span></span>`;
  }
  return sceneName;
}

function showSceneTooltip(num, event) {
  if (currentSceneToast) {
    currentSceneToast.remove();
    currentSceneToast = null;
  }
  const full = getSceneFullName(num);
  const toast = document.createElement('div');
  toast.textContent = full;
  toast.style.cssText = `position:fixed;background:#1e293b;color:white;padding:6px 12px;border-radius:6px;font-size:0.85rem;z-index:9999;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,0.2);`;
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
  inquiries = [];
  (data || []).forEach(row => {
    edits[`${row.id}|${row.field}`] = row.content;
    if (row.id === 'inquiry') {
      try {
        const post = JSON.parse(row.content);
        post._field = row.field;
        inquiries.push(post);
      } catch(e) {}
    }
  });
  inquiries.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  PROP_DATA.roles.forEach((r, i) => {
    const id = 'role-' + i;
    const saved = edits[`${id}|propsJson`];
    if (saved) {
      try { roleProps[id] = JSON.parse(saved); } catch (e) { roleProps[id] = []; }
    } else {
      roleProps[id] = (r.props || '').split(',').map(p => ({
        name: p.trim(), scene: '', status: 'todo', innRole: '', outRole: ''
      })).filter(p => p.name);
      const sceneList = (r.scenes || '').split(',').map(s => s.trim()).filter(Boolean);
      roleProps[id] = roleProps[id].map((p, idx) => ({
        name: p.name || '', scene: sceneList[idx] || '', status: 'todo', innRole: '', outRole: ''
      }));
    }
    roleProps[id] = (roleProps[id] || []).map(p => ({
      name: p.name || '', scene: p.scene || '', status: p.status || 'todo',
      innRole: p.innRole || '', outRole: p.outRole || ''
    }));
    finalEditors[id] = edits[`${id}|finalEditor`] || '';
    roleMemos[id] = edits[`${id}|roleMemo`] || '';
  });

  checkStatuses = {};
  Object.keys(edits).forEach(key => {
    if (key.startsWith('check|')) {
      const parts = key.split('|');
      if (parts.length >= 4) {
        const show = parts[1];
        const roleId = parts[2];
        const propName = parts.slice(3).join('|');
        checkStatuses[`${show}|${roleId}|${propName}`] = edits[key];
      }
    }
  });
}

async function saveEdit(id, field, content) {
  const key = `${id}|${field}`;
  edits[key] = content;
  const { error } = await sb.from('prop_edits').upsert({ id, field, content, updated_at: new Date().toISOString() });
  if (error) console.error(error);
}

async function deleteEdit(id, field) {
  const { error } = await sb.from('prop_edits').delete().eq('id', id).eq('field', field);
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
  lockBodyScroll();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.onclick = (e) => { if (e.target === overlay) { overlay.remove(); unlockBodyScroll(); } };
  const safeText = text.replace(/</g, '<').replace(/>/g, '>');
  overlay.innerHTML = `
    <div class="modal" style="max-width:480px;">
      <h3>메모</h3>
      <div style="white-space:pre-wrap; line-height:1.6;">${safeText}</div>
      <div style="margin-top:16px; text-align:right;">
        <button onclick="this.closest('.modal-overlay').remove(); unlockBodyScroll();" style="background:#94a3b8; color:white;">닫기</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

function openMemoByRole(roleId, event) {
  if (event) { event.preventDefault(); event.stopPropagation(); }
  showMemoPopup(roleMemos[roleId] || '');
}

function openJointPopup(field, idx, currentValue, callback) {
  lockBodyScroll();
  const selected = (currentValue || '').split(',').map(s => s.trim()).filter(Boolean);
  let html = `<div class="modal-overlay" id="joint-popup" style="z-index:1001;">
    <div class="modal" style="max-width:420px; text-align:center;">
      <h3>${field === 'inn' ? '반입' : '회수'} 공동 담당 선택</h3>
      <div style="display:flex; flex-wrap:wrap; gap:20px; margin:20px 0; justify-content:center;">
        ${ROLE_NAMES.map(rn => `
          <div style="display:flex; flex-direction:column; align-items:center; gap:6px;">
            <input type="checkbox" value="${rn}" ${selected.includes(rn)?'checked':''} style="width:18px; height:18px;">
            <span style="font-size:0.9rem;">${rn}</span>
          </div>
        `).join('')}
      </div>
      <div style="text-align:center;">
        <button onclick="confirmJoint('${field}', ${idx})" style="background:${ACCENT}; color:white; margin-right:8px;">확인</button>
        <button onclick="document.getElementById('joint-popup').remove(); unlockBodyScroll();" style="background:#94a3b8; color:white;">취소</button>
      </div>
    </div>
  </div>`;
  document.body.insertAdjacentHTML('beforeend', html);
  window.confirmJoint = (f, i) => {
    const checks = document.querySelectorAll('#joint-popup input:checked');
    const values = Array.from(checks).map(cb => cb.value).join(', ');
    callback(values);
    document.getElementById('joint-popup').remove();
    unlockBodyScroll();
  };
}

function renderRoles() {
  const el = document.getElementById('roles');
  let html = `
    <div style="margin-bottom:12px; font-size:0.85rem; color:#475569;">
      <strong>상태 표시:</strong>
      <span class="status ready" style="margin-left:8px;">확인</span>
      <span class="status editing" style="margin-left:8px;">수정중</span>
      <span class="status todo" style="margin-left:8px;">대기</span>
    </div>
    <div class="table-wrapper"><table><thead><tr><th>배역</th><th>준비 소품</th><th>메모</th><th>최종 수정</th><th></th></tr></thead><tbody>
  `;
  PROP_DATA.roles.forEach((r, i) => {
    const id = 'role-' + i;
    const props = roleProps[id] || [];
    const propsHtml = props.map(p => {
      const nums = extractSceneNumbers(p.scene);
      const numsHtml = nums ? nums.split(', ').map(num => {
        const full = getSceneFullName(num);
        return `<span class="scene-num" title="${full}" onclick="showSceneTooltip('${num}', event)">${num}</span>`;
      }).join(', ') : '';
      const namePart = numsHtml ? `${p.name} (${numsHtml})` : p.name;
      return `<span class="status ${statusClass(p.status)}" style="margin:2px 4px 2px 0; display:inline-block;">${namePart}</span>`;
    }).join(' ') || '-';
    const memo = roleMemos[id] || '';
    const memoDisplay = memo.trim() ? `<span style="color:${ACCENT}; cursor:pointer; text-decoration:underline;" onclick="openMemoByRole('${id}', event)">메모 보기</span>` : '-';
    const final = finalEditors[id] || '-';
    html += `<tr>
      <td><strong>${r.role}</strong></td>
      <td>${propsHtml}</td>
      <td>${memoDisplay}</td>
      <td>${final}</td>
      <td><button onclick="openRoleModal('${id}')" style="background:${ACCENT}; color:white; border:none; padding:6px 12px; border-radius:6px; cursor:pointer;">수정</button></td>
    </tr>`;
  });
  html += '</tbody></table></div>';
  el.innerHTML = html;
}

function openRoleModal(roleId) {
  lockBodyScroll();
  const roleIndex = parseInt(roleId.split('-')[1]);
  const roleName = PROP_DATA.roles[roleIndex].role;
  const props = roleProps[roleId] || [];
  const doubles = DOUBLE_CAST[roleName] || [];
  const currentMemo = roleMemos[roleId] || '';
  const currentFinal = finalEditors[roleId] || '';
  pendingFinalEditor[roleId] = currentFinal;
  let modalHtml = `
    <div class="modal-overlay" onclick="if(event.target.classList.contains('modal-overlay')) closeModal()">
      <div class="modal" id="role-edit-modal">
        <h3>${roleName} 소품 수정</h3>
        <div id="modal-props">
  `;
  props.forEach((p, idx) => {
    const isOutJoint = (p.outRole || '').includes(',');
    modalHtml += `
      <div style="margin-bottom:12px; padding:8px; background:#f8fafc; border-radius:6px; position:relative;">
        <input placeholder="소품명" value="${p.name}" data-idx="${idx}" data-field="name" style="width:calc(100% - 60px);">
        <button onclick="deleteProp(this)" style="position:absolute; top:8px; right:8px; background:#ef4444; color:white; border:none; padding:4px 8px; border-radius:4px; cursor:pointer; font-size:0.75rem;">삭제</button>
        <select data-idx="${idx}" data-field="scene" style="margin-top:6px; width:100%;">
          <option value="">장면 선택</option>
          ${SCENE_OPTIONS.map(s => `<option ${p.scene===s?'selected':''}>${s}</option>`).join('')}
        </select>
        <div style="display:flex; gap:8px; margin-top:4px;">
          <select data-idx="${idx}" data-field="innRole" style="flex:1;">
            <option value="">반입 담당</option>
            ${ROLE_NAMES.map(rn => `<option ${p.innRole===rn?'selected':''}>${rn}</option>`).join('')}
          </select>
          <select data-idx="${idx}" data-field="outRole" style="flex:1;" data-joint="${isOutJoint ? (p.outRole || '') : ''}">
            <option value="">회수 담당</option>
            <option value="회수 없음" ${p.outRole==='회수 없음'?'selected':''}>회수 없음</option>
            <option value="공동" ${isOutJoint?'selected':''}>공동</option>
            ${ROLE_NAMES.map(rn => `<option ${!isOutJoint && p.outRole===rn?'selected':''}>${rn}</option>`).join('')}
          </select>
        </div>
        <select data-idx="${idx}" data-field="status" style="margin-top:4px; width:100%;">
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
        <div id="final-editor-buttons" style="margin-top:8px;">
  `;
  if (doubles.length) {
    doubles.forEach(name => {
      const isSelected = currentFinal === name;
      modalHtml += `<button type="button" data-name="${name}" onclick="selectFinalEditorTemp('${roleId}', '${name}', this)" style="background:${isSelected ? ACCENT : '#e2e8f0'}; color:${isSelected ? 'white' : '#1e293b'}; margin:4px 4px 0 0; padding:6px 12px; border:none; border-radius:6px; cursor:pointer;">${name}</button>`;
    });
  } else {
    modalHtml += `<div style="color:#64748b; font-size:0.85rem;">더블 캐스트 아님</div>`;
  }
  modalHtml += `</div>
        <div style="margin-top:16px;">
          <button onclick="saveRoleFromModal('${roleId}')" style="background:${ACCENT}; color:white;">저장</button>
          <button onclick="closeModal()" style="background:#94a3b8; color:white;">취소</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById('modal-container').innerHTML = modalHtml;
  const modal = document.getElementById('role-edit-modal');
  if (modal) {
    modal.addEventListener('mousedown', function(e) {
      const target = e.target;
      if (target.tagName === 'SELECT' && target.dataset.field === 'outRole' && target.value === '공동') {
        target.dataset.prev = target.value;
        target.value = '';
      }
    });
    modal.addEventListener('change', function(e) {
      const target = e.target;
      if (target.tagName !== 'SELECT') return;
      if (target.dataset.field === 'outRole' && target.value === '공동') {
        const idx = target.dataset.idx;
        const current = target.getAttribute('data-joint') || '';
        openJointPopup('out', idx, current, v => target.setAttribute('data-joint', v));
      }
    });
    modal.addEventListener('blur', function(e) {
      const target = e.target;
      if (target.tagName === 'SELECT' && target.dataset.prev && !target.value) {
        target.value = target.dataset.prev;
        delete target.dataset.prev;
      }
    }, true);
  }
}

function deleteProp(btn) {
  const propDiv = btn.closest('div');
  if (propDiv) propDiv.remove();
}

function selectFinalEditorTemp(roleId, name, btn) {
  const current = pendingFinalEditor[roleId] || '';
  if (current === name) {
    pendingFinalEditor[roleId] = '';
    btn.style.background = '#e2e8f0';
    btn.style.color = '#1e293b';
  } else {
    pendingFinalEditor[roleId] = name;
    const container = document.getElementById('final-editor-buttons');
    if (container) {
      container.querySelectorAll('button').forEach(b => {
        b.style.background = '#e2e8f0';
        b.style.color = '#1e293b';
      });
      btn.style.background = ACCENT;
      btn.style.color = 'white';
    }
  }
}

function closeModal() {
  document.getElementById('modal-container').innerHTML = '';
  unlockBodyScroll();
}

function addPropInModal(roleId) {
  const propsContainer = document.getElementById('modal-props');
  if (!propsContainer) return;
  const idx = propsContainer.children.length;
  const newPropHtml = `
    <div style="margin-bottom:12px; padding:8px; background:#f8fafc; border-radius:6px; position:relative;">
      <input placeholder="소품명" value="" data-idx="${idx}" data-field="name" style="width:calc(100% - 60px);">
      <button onclick="deleteProp(this)" style="position:absolute; top:8px; right:8px; background:#ef4444; color:white; border:none; padding:4px 8px; border-radius:4px; cursor:pointer; font-size:0.75rem;">삭제</button>
      <select data-idx="${idx}" data-field="scene" style="margin-top:6px; width:100%;">
        <option value="">장면 선택</option>
        ${SCENE_OPTIONS.map(s => `<option>${s}</option>`).join('')}
      </select>
      <div style="display:flex; gap:8px; margin-top:4px;">
        <select data-idx="${idx}" data-field="innRole" style="flex:1;">
          <option value="">반입 담당</option>
          ${ROLE_NAMES.map(rn => `<option>${rn}</option>`).join('')}
        </select>
        <select data-idx="${idx}" data-field="outRole" style="flex:1;" data-joint="">
          <option value="">회수 담당</option>
          <option value="회수 없음">회수 없음</option>
          <option value="공동">공동</option>
          ${ROLE_NAMES.map(rn => `<option>${rn}</option>`).join('')}
        </select>
      </div>
      <select data-idx="${idx}" data-field="status" style="margin-top:4px; width:100%;">
        <option value="todo">대기</option>
        <option value="ready">확인</option>
        <option value="editing">수정중</option>
      </select>
    </div>
  `;
  propsContainer.insertAdjacentHTML('beforeend', newPropHtml);
  const newDiv = propsContainer.lastElementChild;
  if (newDiv) {
    newDiv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const input = newDiv.querySelector('input');
    if (input) setTimeout(() => input.focus(), 100);
  }
}

async function saveRoleFromModal(roleId) {
  const modal = document.querySelector('.modal');
  if (!modal) return;
  const newProps = [];
  modal.querySelectorAll('#modal-props > div').forEach(div => {
    const name = div.querySelector('[data-field="name"]')?.value || '';
    const scene = div.querySelector('[data-field="scene"]')?.value || '';
    const status = div.querySelector('[data-field="status"]')?.value || 'todo';
    const innSelect = div.querySelector('[data-field="innRole"]');
    let innRole = innSelect?.value || '';
    const outSelect = div.querySelector('[data-field="outRole"]');
    let outRole = outSelect?.value || '';
    if (outRole === '공동') outRole = outSelect.getAttribute('data-joint') || '';
    if (name.trim()) newProps.push({ name: name.trim(), scene, innRole, outRole, status });
  });
  roleProps[roleId] = newProps;
  const memo = document.getElementById('role-memo-input')?.value.trim() || '';
  roleMemos[roleId] = memo;
  const finalName = pendingFinalEditor[roleId] || '';
  finalEditors[roleId] = finalName;
  await saveEdit(roleId, 'finalEditor', finalName);
  await saveEdit(roleId, 'propsJson', JSON.stringify(newProps));
  await saveEdit(roleId, 'roleMemo', memo);
  closeModal();
  renderAll();
}

function renderScenes() {
  const el = document.getElementById('scenes');
  let html = '<div class="table-wrapper"><table><thead><tr><th>장면</th><th>소품</th><th>IN 반입</th><th>OUT 회수</th><th>상태</th></tr></thead><tbody>';
  SCENE_OPTIONS.forEach(sceneName => {
    const propsForScene = [];
    Object.values(roleProps).forEach(props => {
      props.forEach(p => { if (p.scene === sceneName && p.name) propsForScene.push(p); });
    });
    propsForScene.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    if (propsForScene.length > 0) {
      propsForScene.forEach((p, idx) => {
        const inn = p.innRole || '-';
        const out = p.outRole || '-';
        const sceneCell = idx === 0 ? formatSceneCell(sceneName) : '';
        html += `<tr><td>${sceneCell}</td><td>${p.name}</td><td>${inn}</td><td>${out}</td><td><span class="status ${statusClass(p.status)}">${statusLabel(p.status)}</span></td></tr>`;
      });
    } else {
      html += `<tr><td>${formatSceneCell(sceneName)}</td><td style="color:#94a3b8;">-</td><td>-</td><td>-</td><td>-</td></tr>`;
    }
  });
  html += '</tbody></table></div>';
  el.innerHTML = html;
}

function getCheckStatus(show, roleId, propName) {
  return checkStatuses[`${show}|${roleId}|${propName}`] || 'todo';
}

function setCheckStatus(show, roleId, propName, status) {
  const key = `${show}|${roleId}|${propName}`;
  checkStatuses[key] = status;
  saveEdit('check', key, status);
}

function getRoleCheckSummary(show, roleId) {
  const props = roleProps[roleId] || [];
  if (!props.length) return 'todo';
  const sts = props.map(p => getCheckStatus(show, roleId, p.name));
  const readyCount = sts.filter(s => s === 'ready').length;
  if (readyCount === sts.length) return 'ready';
  if (readyCount === 0) return 'todo';
  return 'mixed';
}

function getShowOverallStatus(show) {
  const summaries = PROP_DATA.roles.map((_, i) => getRoleCheckSummary(show, 'role-' + i));
  const readyCount = summaries.filter(s => s === 'ready').length;
  if (readyCount === summaries.length) return 'ready';
  if (readyCount === 0) return 'todo';
  return 'mixed';
}

function renderCheck() {
  const el = document.getElementById('check');
  if (!el) return;
  let html = `<div class="show-selector">
    ${SHOWS.map(s => {
      const overall = getShowOverallStatus(s);
      const cls = overall === 'ready' ? 'check-ready' : overall === 'mixed' ? 'check-mixed' : 'check-todo';
      return `<button class="${s===currentShow?'active':''} ${cls}" onclick="selectShow('${s}')">${s}</button>`;
    }).join('')}
  </div><div class="role-buttons">`;
  PROP_DATA.roles.forEach((r, i) => {
    const id = 'role-' + i;
    const summary = getRoleCheckSummary(currentShow, id);
    const cls = summary === 'ready' ? 'check-ready' : summary === 'mixed' ? 'check-mixed' : 'check-todo';
    html += `<button class="role-btn ${cls}" onclick="selectCheckRole('${id}')" style="color:${ACCENT};">${r.role}</button>`;
  });
  html += '</div>';
  if (currentShow === '리허설') {
    html += `<div style="margin-bottom:12px;">
      <button onclick="resetShowRole('${currentShow}', selectedCheckRole)" style="background:#ef4444; color:white; border:none; padding:6px 12px; border-radius:6px; cursor:pointer;" ${selectedCheckRole ? '' : 'disabled'}>${selectedCheckRole ? PROP_DATA.roles[parseInt(selectedCheckRole.split('-')[1])].role + ' 리셋' : '배역 선택 후 리셋'}</button>
    </div>`;
  }
  if (selectedCheckRole) {
    const roleIndex = parseInt(selectedCheckRole.split('-')[1]);
    const roleName = PROP_DATA.roles[roleIndex].role;
    const props = roleProps[selectedCheckRole] || [];
    const sorted = [...props].sort((a, b) => {
      const sa = SCENE_OPTIONS.indexOf(a.scene);
      const sbIdx = SCENE_OPTIONS.indexOf(b.scene);
      return (sa === -1 ? 999 : sa) - (sbIdx === -1 ? 999 : sbIdx);
    });
    html += `<h3 style="margin:16px 0 8px; color:${ACCENT};">${roleName} 소품 체크 (${currentShow})</h3><div class="timeline">`;
    let lastScene = null;
    sorted.forEach(p => {
      if (p.scene && p.scene !== lastScene) {
        html += `<div style="font-weight:600; color:${ACCENT}; margin:12px 0 6px;">${p.scene || '장면 미정'}</div>`;
        lastScene = p.scene;
      }
      const st = getCheckStatus(currentShow, selectedCheckRole, p.name);
      html += `<span class="prop-chip ${st}" onclick="toggleCheckProp('${currentShow}', '${selectedCheckRole}', '${p.name.replace(/'/g, "\\'")}')">${p.name}</span>`;
    });
    html += '</div>';
  }
  el.innerHTML = html;
}

function selectShow(show) { currentShow = show; selectedCheckRole = null; renderCheck(); }
function selectCheckRole(roleId) { selectedCheckRole = roleId; renderCheck(); }
function toggleCheckProp(show, roleId, propName) {
  const current = getCheckStatus(show, roleId, propName);
  setCheckStatus(show, roleId, propName, current === 'ready' ? 'todo' : 'ready');
  renderCheck();
}
async function resetShowRole(show, roleId) {
  if (!roleId) return;
  (roleProps[roleId] || []).forEach(p => setCheckStatus(show, roleId, p.name, 'todo'));
  renderCheck();
}

function renderAll() {
  renderRoles();
  renderScenes();
  renderCheck();
  renderInquiry();
}

function switchTab(tab) {
  document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  const btn = document.querySelector(`nav button[data-tab="${tab}"]`);
  if (btn) btn.classList.add('active');
  const section = document.getElementById(tab);
  if (section) section.classList.add('active');
  localStorage.setItem('bodo-active-tab', tab);
}

document.querySelectorAll('nav button').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function restoreTab() {
  const saved = localStorage.getItem('bodo-active-tab');
  if (saved && ['roles', 'scenes', 'check', 'inquiry'].includes(saved)) switchTab(saved);
}

function openGuide() {
  lockBodyScroll();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.onclick = (e) => { if (e.target === overlay) { overlay.remove(); unlockBodyScroll(); } };
  overlay.innerHTML = `
    <div class="modal" style="max-width:560px;">
      <h3>이용 안내</h3>
      <div class="guide-tabs">
        <button class="active" onclick="showGuideTab('roles', this)">배역별 소품</button>
        <button onclick="showGuideTab('scenes', this)">장면별 인아웃</button>
        <button onclick="showGuideTab('check', this)">공연 체크</button>
      </div>
      <div id="guide-content" class="guide-content"></div>
      <div style="margin-top:16px; text-align:right;">
        <button onclick="this.closest('.modal-overlay').remove(); unlockBodyScroll();" style="background:#94a3b8; color:white;">닫기</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  showGuideTab('roles', overlay.querySelector('.guide-tabs button'));
}

function showGuideTab(tab, btn) {
  document.querySelectorAll('.guide-tabs button').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const content = document.getElementById('guide-content');
  if (!content) return;
  if (tab === 'roles') {
    content.innerHTML = `<h4>배역별 소품</h4><ul>
      <li><strong>수정</strong> 버튼을 누르면 팝업이 열립니다.</li>
      <li>소품 이름, 장면, 반입/회수 담당, 상태를 입력할 수 있습니다.</li>
      <li>장면은 01~12 중 선택하면 됩니다. (툴팁으로 장면 이름 확인 가능)</li>
      <li>회수에서 <strong>공동</strong>을 선택하면 여러 배역을 같이 선택할 수 있습니다.</li>
      <li>소품 삭제 버튼으로 해당 소품을 지울 수 있습니다.</li>
      <li>저장하면 표와 장면별 인아웃에 즉시 반영됩니다.</li>
      <li>더블 캐스트는 최종 수정자를 선택할 수 있습니다. (다시 누르면 취소)</li>
    </ul><p style="color:${ACCENT}; font-size:0.85rem; margin-top:8px;">예: 정배 선언문 → 장면 01 선택 → 반입 정배 → 저장</p>`;
  } else if (tab === 'scenes') {
    content.innerHTML = `<h4>장면별 인아웃</h4><ul>
      <li>배역별 소품에서 설정한 소품이 장면 순서대로 자동 정리됩니다.</li>
      <li>같은 장면 안의 소품은 가나다순으로 정렬됩니다.</li>
      <li>반입/회수 담당자가 함께 표시됩니다.</li>
      <li>소품을 수정하면 여기서도 즉시 반영됩니다.</li>
    </ul><p style="color:${ACCENT}; font-size:0.85rem; margin-top:8px;">예: 01 기자회견 장면에 선언문이 반입 정배·주혁으로 표시</p>`;
  } else {
    content.innerHTML = `<h4>공연 체크</h4><ul>
      <li>위에서 회차를 선택합니다. (리허설, 9일 첫공 등)</li>
      <li>회차 버튼 색상으로 전체 준비 상태를 확인할 수 있습니다.</li>
      <li>배역 버튼을 누르면 해당 배역 소품이 장면 순서대로 보입니다.</li>
      <li>소품을 클릭하면 <strong>준비됨 ↔ 대기</strong>로 바뀝니다.</li>
      <li>리허설만 배역별 <strong>리셋</strong> 버튼이 있습니다.</li>
    </ul><p style="color:${ACCENT}; font-size:0.85rem; margin-top:8px;">예: 리허설 → 정배 클릭 → 선언문 클릭하면 준비됨으로 변화</p>`;
  }
}

// ===== 문의사항 =====
function renderInquiry() {
  const el = document.getElementById('inquiry');
  if (!el) return;
  const total = inquiries.length;
  const totalPages = Math.max(1, Math.ceil(total / INQUIRY_PER_PAGE));
  if (inquiryPage > totalPages) inquiryPage = totalPages;
  const start = (inquiryPage - 1) * INQUIRY_PER_PAGE;
  const pageItems = inquiries.slice(start, start + INQUIRY_PER_PAGE);

  let html = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:8px;">
      <div style="font-size:0.9rem; color:#475569;">총 ${total}개의 글</div>
      <button onclick="openInquiryWrite()" style="background:${ACCENT}; color:white; border:none; padding:10px 18px; border-radius:999px; cursor:pointer; font-weight:600;">글쓰기</button>
    </div>
  `;
  if (pageItems.length === 0) {
    html += `<div class="inquiry-list"><div style="padding:40px 20px; text-align:center; color:#8b8b9e;">아직 올린 글이 없습니다.</div></div>`;
  } else {
    html += '<div class="inquiry-list">';
    pageItems.forEach(post => {
      const date = post.createdAt ? new Date(post.createdAt).toLocaleDateString('ko-KR') : '';
      html += `<div class="inquiry-item" onclick="openInquiryView('${post._field}')">
        <div class="inquiry-title">${escapeHtml(post.title || '제목 없음')}</div>
        <div class="inquiry-meta">${escapeHtml(post.role || '')} · ${date}</div>
      </div>`;
    });
    html += '</div>';
  }
  if (totalPages > 1) {
    html += '<div class="pagination">';
    for (let i = 1; i <= totalPages; i++) {
      html += `<button class="${i===inquiryPage?'active':''}" onclick="goInquiryPage(${i})">${i}</button>`;
    }
    html += '</div>';
  }
  el.innerHTML = html;
}

function goInquiryPage(page) {
  inquiryPage = page;
  renderInquiry();
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&').replace(/</g,'<').replace(/>/g,'>').replace(/"/g,'"');
}

function openInquiryWrite() {
  lockBodyScroll();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.onclick = (e) => { if (e.target === overlay) { overlay.remove(); unlockBodyScroll(); } };
  overlay.innerHTML = `
    <div class="modal" style="max-width:480px;">
      <h3>글쓰기</h3>
      <input id="inq-title" placeholder="제목" style="width:100%;">
      <select id="inq-role" style="width:100%;">
        <option value="">배역 선택 (선택)</option>
        ${ROLE_NAMES.map(r => `<option>${r}</option>`).join('')}
        <option>기타</option>
      </select>
      <input id="inq-pw" type="password" placeholder="게시글 비밀번호 (삭제 시 필요)" style="width:100%;">
      <textarea id="inq-body" placeholder="내용" style="width:100%; min-height:120px;"></textarea>
      <div style="margin-top:8px;">
        <button onclick="saveInquiry()" style="background:${ACCENT}; color:white;">저장</button>
        <button onclick="this.closest('.modal-overlay').remove(); unlockBodyScroll();" style="background:#94a3b8; color:white;">취소</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

async function saveInquiry() {
  const title = document.getElementById('inq-title')?.value.trim();
  const role = document.getElementById('inq-role')?.value || '';
  const password = document.getElementById('inq-pw')?.value || '';
  const body = document.getElementById('inq-body')?.value.trim();
  if (!title) { alert('제목을 입력해주세요.'); return; }
  if (!password) { alert('비밀번호를 입력해주세요. (삭제 시 필요)'); return; }
  if (!body) { alert('내용을 입력해주세요.'); return; }
  const field = 'inq_' + Date.now();
  const post = { title, role, password, body, createdAt: Date.now() };
  await saveEdit('inquiry', field, JSON.stringify(post));
  document.querySelector('.modal-overlay')?.remove();
  unlockBodyScroll();
  await loadEdits();
  inquiryPage = 1;
  renderInquiry();
}

function openInquiryView(field) {
  const post = inquiries.find(p => p._field === field);
  if (!post) return;
  lockBodyScroll();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.onclick = (e) => { if (e.target === overlay) { overlay.remove(); unlockBodyScroll(); } };
  const date = post.createdAt ? new Date(post.createdAt).toLocaleString('ko-KR') : '';
  overlay.innerHTML = `
    <div class="modal" style="max-width:520px;">
      <h3>${escapeHtml(post.title)}</h3>
      <div style="font-size:0.85rem; color:#8b8b9e; margin-bottom:12px;">${escapeHtml(post.role || '배역 없음')} · ${date}</div>
      <div style="white-space:pre-wrap; line-height:1.7; margin-bottom:16px;">${escapeHtml(post.body)}</div>
      <div style="display:flex; gap:8px; justify-content:flex-end;">
        <button onclick="promptDeleteInquiry('${field}')" style="background:#ef4444; color:white;">삭제</button>
        <button onclick="this.closest('.modal-overlay').remove(); unlockBodyScroll();" style="background:#94a3b8; color:white;">닫기</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

function promptDeleteInquiry(field) {
  const post = inquiries.find(p => p._field === field);
  if (!post) return;
  const pw = prompt('삭제하려면 게시글 비밀번호를 입력해주세요.');
  if (pw === null) return;
  if (pw !== post.password) {
    alert('비밀번호가 일치하지 않습니다.');
    return;
  }
  deleteInquiry(field);
}

async function deleteInquiry(field) {
  await deleteEdit('inquiry', field);
  document.querySelector('.modal-overlay')?.remove();
  unlockBodyScroll();
  await loadEdits();
  renderInquiry();
}

async function init() {
  try {
    await Promise.all([loadStatuses(), loadEdits()]);
  } catch (e) {
    console.error('load error', e);
  }
  renderAll();
  restoreTab();

  sb.channel('prop-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prop_status' }, payload => {
      if (payload.new) statuses[payload.new.id] = payload.new.status;
      renderAll();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prop_edits' }, payload => {
      loadEdits().then(() => renderAll());
    })
    .subscribe();
}

init();
