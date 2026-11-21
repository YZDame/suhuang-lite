const form = document.querySelector('form');
const token = document.querySelector('#token');
const button = form.querySelector('button');
const disconnect = document.querySelector('#disconnect');
const status = document.querySelector('#status');
let actionError = false;
let inFlight = false;
let lastBusy = false;

const activePhases = new Set(['capture', 'grading', 'ready', 'submitting', 'stopping']);
const phaseText = {
  idle: '已连接，等待本机开始。',
  capture: '正在读取当前答卷。',
  grading: '本机正在评分。',
  ready: '正在准备填写分数。',
  submitting: '正在等待智学网换卷。',
  stopping: '本机正在停止。',
  stopped: '本机已停止。',
  completed: '阅卷任务已完成。',
  error: '阅卷已暂停，请查看本机。',
};

function syncDisconnect(reply) {
  if (reply && ('connected' in reply || 'otherTab' in reply || 'phase' in reply)) {
    const connected = Boolean(reply.connected ?? (reply.otherTab || reply.phase));
    lastBusy = Boolean(reply.busy ?? activePhases.has(reply.phase));
    disconnect.hidden = !connected;
  } else if (reply?.error === 'attachment_busy') {
    lastBusy = true;
  }
  disconnect.disabled = inFlight || lastBusy;
}

function show(reply) {
  syncDisconnect(reply);
  if (reply?.error === 'unsupported_tab') status.textContent = '请先打开智学网阅卷标签页。';
  else if (reply?.error === 'attachment_busy') status.textContent = '当前连接仍在工作，请先在本机停止。';
  else if (reply?.error === 'invalid_token') status.textContent = '请输入 64 位小写十六进制令牌。';
  else if (!reply?.ok) status.textContent = '连接失败，请检查本机服务和令牌。';
  else if (reply.otherTab) status.textContent = '已连接到另一个标签页。';
  else if (reply.phase === 'idle' && !reply.pageReady) status.textContent = '已连接本机，等待当前阅卷页就绪。';
  else status.textContent = phaseText[reply.phase] || '尚未连接。';
}

async function refresh() {
  if (inFlight || actionError) return;
  try {
    const reply = await chrome.runtime.sendMessage({ type: 'lite:status' });
    if (!inFlight && !actionError) show(reply);
  } catch {
    if (!inFlight && !actionError) show(null);
  }
}

refresh();
setInterval(refresh, 1400);

form.addEventListener('submit', async event => {
  event.preventDefault();
  inFlight = true;
  button.disabled = true;
  disconnect.disabled = true;
  status.textContent = '正在连接…';
  try {
    const reply = await chrome.runtime.sendMessage({ type: 'lite:attach', token: token.value.trim() });
    actionError = !reply?.ok;
    show(reply);
    if (reply?.ok) token.value = '';
  } catch {
    actionError = true;
    show(null);
  } finally {
    inFlight = false;
    button.disabled = false;
    disconnect.disabled = lastBusy;
  }
});

disconnect.addEventListener('click', async () => {
  if (inFlight || disconnect.disabled) return;
  inFlight = true;
  button.disabled = true;
  disconnect.disabled = true;
  status.textContent = '正在断开…';
  try {
    const reply = await chrome.runtime.sendMessage({ type: 'lite:detach' });
    actionError = !reply?.ok;
    if (reply?.ok) {
      lastBusy = false;
      disconnect.hidden = true;
      status.textContent = '已断开连接。';
    } else {
      show(reply);
    }
  } catch {
    actionError = true;
    show(null);
  } finally {
    inFlight = false;
    button.disabled = false;
    disconnect.disabled = lastBusy;
  }
});
