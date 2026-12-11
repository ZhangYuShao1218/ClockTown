import type { Script } from '../types';
import { AllRoles } from '../roles';

export const BaoZouGeBuLin: Script = {
  id: 'bao_zou_ge_bu_lin',
  name: '暴揍哥布林 Bao Zou Ge Bu Lin',
  description: `由太一創作的國內民間創意劇本，圍繞哥布林、魔鬼代言人、寡婦與牙噶巴卜展開，考驗玩家在處決與發言之間的心理博弈。`,
  recommendedPlayers: "7 - 15",
  difficulty: "進階",
  author: "太一",
  roles: [
    // 鎮民 13
    AllRoles['investigator'],
    AllRoles['clockmaker'],
    AllRoles['balloonist'],
    AllRoles['gambler'],
    AllRoles['town_crier'],
    AllRoles['seamstress'],
    AllRoles['juggler'],
    AllRoles['alsaahir'],
    AllRoles['philosopher'],
    AllRoles['tea_lady'],
    AllRoles['fool'],
    AllRoles['banshee'],
    AllRoles['gossip'],
    // 外來者 4
    AllRoles['golem'],
    AllRoles['recluse'],
    AllRoles['ogre'],
    AllRoles['drunk'],
    // 爪牙 5
    AllRoles['goblin'],
    AllRoles['witch'],
    AllRoles['devils_advocate'],
    AllRoles['widow'],
    AllRoles['cerenovus'],
    // 惡魔 3
    AllRoles['fang_gu'],
    AllRoles['yaggababble'],
    AllRoles['vortox'],
    // 傳奇角色 1
    AllRoles['djinn'],
  ]
};
