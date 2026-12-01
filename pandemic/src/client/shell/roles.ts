import type { RoleId } from '../../engine/types.ts';
import { ROLE_INFO, roleIcon } from '../cards/api.ts';

export interface RoleInfo {
  name: string;
  colour: string;
  summary: string;
  abilities: string[];
}

export function roleInfo(role: RoleId): RoleInfo {
  return ROLE_INFO[role] ?? { name: role, colour: '#8899aa', summary: '', abilities: [] };
}

export function roleIconHtml(role: RoleId, size = 36): string {
  return roleIcon(role, size).outerHTML;
}
