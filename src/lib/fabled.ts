import { AllRoles } from '../data/roles';
import type { Role } from '../data/types';

/** 依角色 ID 解析傳奇角色，若為「說書人自訂」則套用自訂規則文字。 */
export function resolveFabledRole(roleId: string | null | undefined, customFabledRule?: string): Role | null {
  if (!roleId) return null;
  const base = Object.values(AllRoles).find(r => r.id === roleId) ?? null;
  if (!base) return null;
  if (roleId === 'storyteller_custom' && customFabledRule?.trim()) {
    return { ...base, ability: customFabledRule.trim() };
  }
  return base;
}
