import type { Script } from '../types';
import { AllRoles } from '../roles';

export const XinShouCun: Script = {
  id: 'xin_shou_cun',
  name: '新手村 Xin Shou Cun',
  description: `由小烯C2H43g創作的國內民間創意劇本（新手村v10），結合秉筆、村夫、限與諾-達鰥等角色，並配有佛教徒、天使與燈神協助新手快速融入。`,
  recommendedPlayers: "7 - 15",
  difficulty: "基礎",
  author: "小烯C2H43g",
  roles: [
    // 鎮民 13
    AllRoles['chef'],
    AllRoles['noble'],
    AllRoles['empath'],
    AllRoles['fortune_teller'],
    AllRoles['chambermaid'],
    AllRoles['seamstress'],
    AllRoles['nightwatchman'],
    AllRoles['monk'],
    AllRoles['slayer'],
    AllRoles['cannibal'],
    AllRoles['bingbi'],
    AllRoles['fisherman'],
    AllRoles['juggler'],
    // 外來者 4
    AllRoles['butler'],
    AllRoles['recluse'],
    AllRoles['klutz'],
    AllRoles['puzzlemaster'],
    // 爪牙 4
    AllRoles['spy'],
    AllRoles['xaan'],
    AllRoles['scarlet_woman'],
    AllRoles['marionette'],
    // 惡魔 2
    AllRoles['imp'],
    AllRoles['no_dashii'],
    // 傳奇角色 3
    AllRoles['buddhist'],
    AllRoles['angel'],
    AllRoles['djinn'],
  ]
};
