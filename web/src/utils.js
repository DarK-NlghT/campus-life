export function fmtTime(v) {
  if (!v) return '';
  const s = String(v).replace('T', ' ').slice(0, 16);
  return s.replace(/^\d{4}-(\d{2})-(\d{2})/, '$1-$2');
}

export function fmtDateTime(v) {
  if (!v) return '';
  return String(v).replace('T', ' ').slice(0, 16);
}

export function statusCls(st) {
  if (['已匹配', '通过', '已通过', '启用', '已同意', '已售出', '已加入', '已生效', '开放', '正常', '已完成'].includes(st)) return 'done';
  if (['待审核', '待确认', '待处理', '招募中', '待赴约', '待自提', '申请中', '待审批', '未生效', '临时禁用'].includes(st)) return 'wait';
  return 'cancel';
}

export function statusText(st) {
  const map = { wait: '待处理', done: '已完成' };
  return st || map.cancel;
}

export function maskSid(sid) {
  const s = String(sid || '');
  if (s.length < 6) return s;
  return s.slice(0, 4) + '****' + s.slice(-2);
}
