import type { Script } from '../types';
import { AllRoles } from '../roles';

export const AiHaoZhaoLing: Script = {
  id: 'ai_hao_zhao_ling',
  name: '哀嚎召靈 The Keening Call',
  description: `海外快速上手推薦劇本（The Keening Call），由 Ember 創作。結合報喪女妖、瘟疫醫生、洗腦師與小怪寶等多樣化角色，在資訊與混亂中展開推理。`,
  recommendedPlayers: "7 - 15",
  difficulty: "進階",
  author: "Ember",
  roles: [
    // 鎮民 13
    AllRoles['chef'],
    AllRoles['philosopher'],
    AllRoles['steward'],
    AllRoles['pixie'],
    AllRoles['fortune_teller'],
    AllRoles['general'],
    AllRoles['town_crier'],
    AllRoles['savant'],
    AllRoles['seamstress'],
    AllRoles['fisherman'],
    AllRoles['banshee'],
    AllRoles['mayor'],
    AllRoles['amnesiac'],
    // 外來者 4
    AllRoles['recluse'],
    AllRoles['snitch'],
    AllRoles['sweetheart'],
    AllRoles['plague_doctor'],
    // 爪牙 4
    AllRoles['cerenovus'],
    AllRoles['witch'],
    AllRoles['mezepheles'],
    AllRoles['xaan'],
    // 惡魔 4
    AllRoles['imp'],
    AllRoles['vigormortis'],
    AllRoles['vortox'],
    AllRoles['lil_monsta'],
  ]
};
