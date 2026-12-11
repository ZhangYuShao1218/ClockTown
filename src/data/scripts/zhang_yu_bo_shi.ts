import type { Script } from '../types';
import { AllRoles } from '../roles';

export const ZhangYuBoShi: Script = {
  id: 'zhang_yu_bo_shi',
  name: '章魚博士 Doctor Octopus',
  description: `由 Bambi 創作的海外社區劇本（Doctor Octopus），以單惡魔諾-達鰥為核心，搭配提線木偶、洗腦師、教父與數學家等角色，考驗毒素與資訊鏈的交叉驗證。`,
  recommendedPlayers: "7 - 15",
  difficulty: "進階",
  author: "Bambi",
  roles: [
    // 鎮民 13
    AllRoles['librarian'],
    AllRoles['steward'],
    AllRoles['empath'],
    AllRoles['fortune_teller'],
    AllRoles['monk'],
    AllRoles['chambermaid'],
    AllRoles['mathematician'],
    AllRoles['oracle'],
    AllRoles['philosopher'],
    AllRoles['juggler'],
    AllRoles['savant'],
    AllRoles['cannibal'],
    AllRoles['ravenkeeper'],
    // 外來者 4
    AllRoles['drunk'],
    AllRoles['recluse'],
    AllRoles['goon'],
    AllRoles['mutant'],
    // 爪牙 4
    AllRoles['scarlet_woman'],
    AllRoles['godfather'],
    AllRoles['cerenovus'],
    AllRoles['marionette'],
    // 惡魔 1
    AllRoles['no_dashii'],
  ]
};
