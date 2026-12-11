import type { Script } from '../types';
import { AllRoles } from '../roles';

export const XianXiangHuanSheng: Script = {
  id: 'xian_xiang_huan_sheng',
  name: '險象環生 Xian Xiang Huan Sheng',
  description: `劇本作者：Zets。集結資訊型鎮民與高互動外來者，搭配提線木偶、暴亂與哨兵，節奏緊湊、真假難辨。`,
  recommendedPlayers: "7 - 15",
  difficulty: "進階",
  author: "Zets",
  roles: [
    // 鎮民 13
    AllRoles['noble'],
    AllRoles['chef'],
    AllRoles['pixie'],
    AllRoles['general'],
    AllRoles['balloonist'],
    AllRoles['king'],
    AllRoles['oracle'],
    AllRoles['savant'],
    AllRoles['seamstress'],
    AllRoles['alchemist'],
    AllRoles['magician'],
    AllRoles['choirboy'],
    AllRoles['cannibal'],
    // 外來者 5
    AllRoles['sweetheart'],
    AllRoles['snitch'],
    AllRoles['politician'],
    AllRoles['lunatic'],
    AllRoles['puzzlemaster'],
    // 爪牙 1
    AllRoles['marionette'],
    // 惡魔 1
    AllRoles['riot'],
    // 傳奇 1
    AllRoles['sentinel'],
  ]
};
