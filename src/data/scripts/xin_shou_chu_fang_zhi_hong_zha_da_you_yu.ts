import type { Script } from '../types';
import { AllRoles } from '../roles';

export const XinShouChuFangZhiHongZhaDaYouYu: Script = {
  id: 'xin_shou_chu_fang_zhi_hong_zha_da_you_yu',
  name: '新手廚房之轟炸大魷魚 Beginner Kitchen',
  description: `由伊特創作的新手向劇本，圍繞水蛭與天使展開，結合祖母、貴族、算命師、戲法師與風琴手等角色，節奏明快且適合新手體驗進階機制。`,
  recommendedPlayers: "7 - 15",
  difficulty: "基礎",
  author: "伊特",
  roles: [
    // 鎮民 13
    AllRoles['chef'],
    AllRoles['grandmother'],
    AllRoles['noble'],
    AllRoles['fortune_teller'],
    AllRoles['sailor'],
    AllRoles['monk'],
    AllRoles['gambler'],
    AllRoles['oracle'],
    AllRoles['philosopher'],
    AllRoles['seamstress'],
    AllRoles['alsaahir'],
    AllRoles['tea_lady'],
    AllRoles['banshee'],
    // 外來者 4
    AllRoles['snitch'],
    AllRoles['golem'],
    AllRoles['drunk'],
    AllRoles['ogre'],
    // 爪牙 4
    AllRoles['godfather'],
    AllRoles['devils_advocate'],
    AllRoles['assassin'],
    AllRoles['organ_grinder'],
    // 惡魔 2
    AllRoles['no_dashii'],
    AllRoles['lleech'],
    // 傳奇角色 3
    AllRoles['siyuzhe'],
    AllRoles['angel'],
    AllRoles['Zenomancer_loric'],
  ]
};
