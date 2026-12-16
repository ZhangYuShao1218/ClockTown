import type { Script } from '../types';
import { AllRoles } from '../roles';

export const QiXiMiAnLu: Script = {
  id: 'qi_xi_mi_an_lu',
  name: '七席「迷」案錄！ The Ballad of Seat 7!',
  description: `鐘樓劇本博物館收錄（第594期，2025-05-09），BOTC世界盃優選劇本（「7席謎案錄」愚人節特別版）。劇本作者：TrashWarlock。在遊戲開始時，第七個座位是空的但正常發放角色，說書人每局遊戲限一次可代表第七個座位發言與參與提名，結合巫師、科學怪人、異端分子與軍團等角色，帶來充滿戲劇張力的推理體驗。`,
  recommendedPlayers: '7 - 15',
  difficulty: '進階',
  author: 'TrashWarlock',
  specialRules: [
    {
      title: '第七把交椅',
      description: '在遊戲開始時，第七個座位是空的，但正常發放角色。每局遊戲限一次，說書人可以代表第七個座位發言，並可以參與提名。說書人決定在扮演第七個座位的角色時，該如何行動。',
    },
  ],
  jinxes: [
    { role1: 'boffin', role2: 'heretic', reason: '惡魔無法擁有異端分子的能力。' },
    { role1: 'boffin', role2: 'drunk', reason: '如果惡魔擁有酒鬼的能力，改為由科學怪人選擇一名玩家：如果他是鎮民，他醉酒。' },
  ],
  roles: [
    // 鎮民 13
    AllRoles['washerwoman'],
    AllRoles['librarian'],
    AllRoles['noble'],
    AllRoles['fortune_teller'],
    AllRoles['dreamer'],
    AllRoles['balloonist'],
    AllRoles['seamstress'],
    AllRoles['soldier'],
    AllRoles['virgin'],
    AllRoles['magician'],
    AllRoles['mayor'],
    AllRoles['farmer'],
    AllRoles['atheist'],
    // 外來者 5
    AllRoles['recluse'],
    AllRoles['saint'],
    AllRoles['damsel'],
    AllRoles['drunk'],
    AllRoles['heretic'],
    // 爪牙 4
    AllRoles['boomdandy'],
    AllRoles['evil_twin'],
    AllRoles['wizard'],
    AllRoles['boffin'],
    // 惡魔 3
    AllRoles['vortox'],
    AllRoles['legion'],
    AllRoles['fang_gu'],
  ],
};
