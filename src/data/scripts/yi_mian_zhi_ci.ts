import type { Script } from '../types';
import { AllRoles } from '../roles';

export const YiMianZhiCi: Script = {
  id: 'yi_mian_zhi_ci',
  name: '一面之辭 Yi Mian Zhi Ci',
  description: `融合華燈初上與經典角色，包含刀客、陰陽師、提刑官、鴆、酒保等特色角色，考驗玩家從片面之詞中拼湊真相的能力。`,
  recommendedPlayers: "7 - 15",
  difficulty: "進階",
  author: "摸魚&靶子",
  roles: [
    // 鎮民 13
    AllRoles['washerwoman'],
    AllRoles['daoke'],
    AllRoles['yinyangshi'],
    AllRoles['tixingguan'],
    AllRoles['fortune_teller'],
    AllRoles['undertaker'],
    AllRoles['monk'],
    AllRoles['professor'],
    AllRoles['nightwatchman'],
    AllRoles['zhen'],
    AllRoles['gossip'],
    AllRoles['savant'],
    AllRoles['farmer'],
    // 外來者 4
    AllRoles['recluse'],
    AllRoles['moonchild'],
    AllRoles['jiubao'],
    AllRoles['golem'],
    // 爪牙 5
    AllRoles['boffin'],
    AllRoles['summoner'],
    AllRoles['widow'],
    AllRoles['assassin'],
    AllRoles['godfather'],
    // 惡魔 3
    AllRoles['imp'],
    AllRoles['shabaloth'],
    AllRoles['po'],
  ]
};
