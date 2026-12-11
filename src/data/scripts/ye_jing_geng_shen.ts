import type { Script } from '../types';
import { AllRoles } from '../roles';

export const YeJingGengShen: Script = {
  id: 'ye_jing_geng_shen',
  name: '夜靜更深 One Quiet Night',
  description: `海外快速上手推薦劇本（One Quiet Night），在靜謐的夜晚中結合召喚師、渦流、諾-達鰥與普卡等多種惡魔，考驗善良陣營的推理與防禦能力。`,
  recommendedPlayers: "7 - 15",
  difficulty: "進階",
  author: "The Good Couch",
  roles: [
    // 鎮民 13
    AllRoles['librarian'],
    AllRoles['noble'],
    AllRoles['pixie'],
    AllRoles['empath'],
    AllRoles['undertaker'],
    AllRoles['innkeeper'],
    AllRoles['monk'],
    AllRoles['gossip'],
    AllRoles['savant'],
    AllRoles['artist'],
    AllRoles['mayor'],
    AllRoles['soldier'],
    AllRoles['farmer'],
    // 外來者 4
    AllRoles['recluse'],
    AllRoles['tinker'],
    AllRoles['saint'],
    AllRoles['drunk'],
    // 爪牙 4
    AllRoles['poisoner'],
    AllRoles['summoner'],
    AllRoles['spy'],
    AllRoles['assassin'],
    // 惡魔 4
    AllRoles['vortox'],
    AllRoles['imp'],
    AllRoles['no_dashii'],
    AllRoles['pukka'],
  ]
};
