import { departmentIcons } from './department-icons.js';
import { esc } from '../../shared/utils.js';
import { portal } from '../../shared/data-service.js';
import { isStrategyUnlocked } from '../../shared/strategy-gate.js';
import { CW_ICONS } from '../content-workspace/constants.js';

export function renderHomeStrategyDirectory() {
  const departments = portal.departments || [];
  return `<section class="wp-home-section" aria-labelledby="home-depts-title"><div class="wp-home-head"><div class="wp-home-head-title-row"><h2 id="home-depts-title">${esc('Chiến lược các phòng ban')}</h2><span class="wp-lock-pill" data-strategy-lock-pill${isStrategyUnlocked() ? ' hidden' : ''} title="Yêu cầu mã PIN" aria-label="Yêu cầu mã PIN">${CW_ICONS.lock}<span>Yêu cầu mã PIN</span></span></div><a href="#strategies" class="wp-home-inline-link">${esc('Xem tất cả')}</a></div><div class="wp-department-icon-grid">${departments.map(d=>`<a class="wp-department-icon-card" href="#departments/${esc(d.id)}${d.workspaceMode === 'communications' ? '/strategy' : ''}" aria-label="${esc(d.name)}"><span class="wp-department-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${departmentIcons[d.id]}</svg></span><span class="wp-department-name">${esc(d.shortName || d.name)}</span></a>`).join('')}</div></section>`;
}
