import type { Script } from '../types';
import { AllRoles } from '../roles';

export const ChangYeXianE: Script = {
  id: 'chang_ye_xian_e',
  name: '長夜險惡 Chang Ye Xian E',
  description: `鐘樓劇本博物館收錄（第280期，2024-09-21），國內快速上手推薦劇本。兇詭難辨。`,
  recommendedPlayers: "7 - 15",
  difficulty: "中等",
  author: "鴨木布拉夫鐘樓小鎮",
  roles: [
    // 鎮民 13
    AllRoles['grandmother'],
    AllRoles['shugenja'],
    AllRoles['fortune_teller'],
    AllRoles['chambermaid'],
    AllRoles['snake_charmer'],
    AllRoles['high_priestess'],
    AllRoles['seamstress'],
    AllRoles['huntsman'],
    AllRoles['exorcist'],
    AllRoles['lycanthrope'],
    AllRoles['artist'],
    AllRoles['fisherman'],
    AllRoles['mayor'],
    // 外來者 4
    AllRoles['drunk'],
    AllRoles['recluse'],
    AllRoles['saint'],
    AllRoles['damsel'],
    // 爪牙 4
    AllRoles['summoner'],
    AllRoles['godfather'],
    AllRoles['pit-hag'],
    AllRoles['psychopath'],
    // 惡魔 4
    AllRoles['po'],
    AllRoles['yaggababble'],
    AllRoles['lleech'],
    AllRoles['leviathan'],
  ]
};
