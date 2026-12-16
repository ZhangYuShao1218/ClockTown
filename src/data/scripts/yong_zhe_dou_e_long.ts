import type { Script } from '../types';
import { AllRoles } from '../roles';

export const YongZheDouELong: Script = {
  id: 'yong_zhe_dou_e_long',
  name: '勇者鬥惡龍',
  description: `鐘樓劇本博物館收錄（第413期，2025-01-11），國內純原創角色劇本。劇本作者：阿良崽。勇者與邪惡的惡魔展開奇幻冒險對決，包含27名原創角色與獨特的私聊規則，帶來充滿角色扮演與策略博弈的全新體驗。`,
  recommendedPlayers: '7 - 15',
  difficulty: '進階',
  author: '阿良崽',
  specialRules: [
    {
      title: '私聊規則',
      description: '①只有第一和第二個白天有固定私聊時間，其餘白天都是公私混聊。②從第一個白天的開始到第二個白天的結束，邪惡方可以文字私聊（小窗）。',
      icon: '/character/character_31_newhero_fabled.png',
    },
  ],
  roles: [
    // 鎮民 14
    AllRoles['_newhero'],
    AllRoles['2_newhero'],
    AllRoles['1_newhero'],
    AllRoles['7_newhero'],
    AllRoles['5_newhero'],
    AllRoles['8_newhero'],
    AllRoles['4_newhero'],
    AllRoles['25_newhero'],
    AllRoles['6_newhero'],
    AllRoles['16_newhero'],
    AllRoles['12_newhero'],
    AllRoles['14_newhero'],
    AllRoles['22_newhero'],
    AllRoles['10_newhero'],
    // 外來者 4
    AllRoles['11_newhero'],
    AllRoles['19_newhero'],
    AllRoles['17_newhero'],
    AllRoles['18_newhero'],
    // 爪牙 4
    AllRoles['20_newhero'],
    AllRoles['23_newhero'],
    AllRoles['21_newhero'],
    AllRoles['9_newhero'],
    // 惡魔 4
    AllRoles['26_newhero'],
    AllRoles['24_newhero'],
    AllRoles['13_newhero'],
    AllRoles['27_newhero'],
    // 傳奇角色 1
    AllRoles['3_newhero'],
  ],
};
