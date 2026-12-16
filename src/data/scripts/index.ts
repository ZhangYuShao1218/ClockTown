import type { Script } from '../types';
import { applyRoleOverrides } from '../../lib/scriptRules';
import { TroubleBrewing } from './trouble_brewing';
import { BadMoonRising } from './bad_moon_rising';
import { SectsAndViolets } from './sects_and_violets';
import { NoGreaterJoy } from './no_greater_joy';
import { Whispers } from './whispers';
import { HostBrainEnigma } from './host_brain_enigma';
import { MidnightCarnival } from './midnight_carnival';
import { StringsPulling } from './strings_pulling';
import { FengYaJi } from './feng_ya_ji';
import { GuiZeGuaiTan } from './gui_ze_guai_tan';
import { XiaoZhangBaHu } from './xiao_zhang_ba_hu';
import { WuXingDaChu } from './wu_xing_da_chu';
import { DuXianManYan } from './du_xian_man_yan';
import { QiangDengYouXi } from './qiang_deng_you_xi';
import { MiYingXunZong } from './mi_ying_xun_zong';
import { WuYeLieChe } from './wu_ye_lie_che';
import { XunWuQiLv } from './xun_wu_qi_lv';
import { WangHaiMiYuan } from './wang_hai_mi_yuan';
import { DaoGuangJianYing } from './dao_guang_jian_ying';
import { YingSuHuaKai } from './ying_su_hua_kai';
import { GuangYuYing } from './guang_yu_ying';
import { EMoXueYuan } from './e_mo_xue_yuan';
import { CaiFengYuBaoLuan } from './cai_feng_yu_bao_luan';
import { YaoYingLeMa } from './yao_ying_le_ma';
import { JiuRiShuShi } from './jiu_ri_shu_shi';
import { BaoBaoBaShi } from './bao_bao_ba_shi';
import { JiLiuYongJin } from './ji_liu_yong_jin';
import { ChangYeXianE } from './chang_ye_xian_e';
import { XianXiangHuanSheng } from './xian_xiang_huan_sheng';
import { YiMianZhiCi } from './yi_mian_zhi_ci';
import { XinShouChuFangZhiHongZhaDaYouYu } from './xin_shou_chu_fang_zhi_hong_zha_da_you_yu';
import { YeJingGengShen } from './ye_jing_geng_shen';
import { AiHaoZhaoLing } from './ai_hao_zhao_ling';
import { BaoZouGeBuLin } from './bao_zou_ge_bu_lin';
import { XinShouCun } from './xin_shou_cun';
import { ZhangYuBoShi } from './zhang_yu_bo_shi';
import { YongZheDouELong } from './yong_zhe_dou_e_long';
import { QiXiMiAnLu } from './qi_xi_mi_an_lu';

const RawScripts: Record<string, Script> = {
  trouble_brewing: TroubleBrewing,
  bad_moon_rising: BadMoonRising,
  sects_and_violets: SectsAndViolets,
  no_greater_joy: NoGreaterJoy,
  whispers: Whispers,
  host_brain_enigma: HostBrainEnigma,
  midnight_carnival: MidnightCarnival,
  strings_pulling: StringsPulling,
  feng_ya_ji: FengYaJi,
  gui_ze_guai_tan: GuiZeGuaiTan,
  xiao_zhang_ba_hu: XiaoZhangBaHu,
  wu_xing_da_chu: WuXingDaChu,
  du_xian_man_yan: DuXianManYan,
  qiang_deng_you_xi: QiangDengYouXi,
  mi_ying_xun_zong: MiYingXunZong,
  wu_ye_lie_che: WuYeLieChe,
  xun_wu_qi_lv: XunWuQiLv,
  wang_hai_mi_yuan: WangHaiMiYuan,
  dao_guang_jian_ying: DaoGuangJianYing,
  ying_su_hua_kai: YingSuHuaKai,
  guang_yu_ying: GuangYuYing,
  e_mo_xue_yuan: EMoXueYuan,
  cai_feng_yu_bao_luan: CaiFengYuBaoLuan,
  yao_ying_le_ma: YaoYingLeMa,
  jiu_ri_shu_shi: JiuRiShuShi,
  bao_bao_ba_shi: BaoBaoBaShi,
  ji_liu_yong_jin: JiLiuYongJin,
  chang_ye_xian_e: ChangYeXianE,
  xian_xiang_huan_sheng: XianXiangHuanSheng,
  yi_mian_zhi_ci: YiMianZhiCi,
  xin_shou_chu_fang_zhi_hong_zha_da_you_yu: XinShouChuFangZhiHongZhaDaYouYu,
  ye_jing_geng_shen: YeJingGengShen,
  ai_hao_zhao_ling: AiHaoZhaoLing,
  bao_zou_ge_bu_lin: BaoZouGeBuLin,
  xin_shou_cun: XinShouCun,
  zhang_yu_bo_shi: ZhangYuBoShi,
  yong_zhe_dou_e_long: YongZheDouELong,
  qi_xi_mi_an_lu: QiXiMiAnLu
};

/** 對外一律使用此份：已套用各劇本 roleOverrides 的角色能力覆寫 */
export const AllScripts: Record<string, Script> = Object.fromEntries(
  Object.entries(RawScripts).map(([id, script]) => [id, applyRoleOverrides(script)])
);

export * from './trouble_brewing';
export * from './bad_moon_rising';
export * from './sects_and_violets';
export * from './no_greater_joy';
export * from './whispers';
export * from './host_brain_enigma';
export * from './midnight_carnival';
export * from './strings_pulling';
export * from './feng_ya_ji';
export * from './gui_ze_guai_tan';
export * from './xiao_zhang_ba_hu';
export * from './wu_xing_da_chu';
export * from './du_xian_man_yan';
export * from './qiang_deng_you_xi';
export * from './mi_ying_xun_zong';
export * from './wu_ye_lie_che';
export * from './xun_wu_qi_lv';
export * from './wang_hai_mi_yuan';
export * from './dao_guang_jian_ying';
export * from './ying_su_hua_kai';
export * from './guang_yu_ying';
export * from './e_mo_xue_yuan';
export * from './cai_feng_yu_bao_luan';
export * from './yao_ying_le_ma';
export * from './jiu_ri_shu_shi';
export * from './bao_bao_ba_shi';
export * from './ji_liu_yong_jin';
export * from './chang_ye_xian_e';
export * from './xian_xiang_huan_sheng';
export * from './yi_mian_zhi_ci';
export * from './xin_shou_chu_fang_zhi_hong_zha_da_you_yu';
export * from './ye_jing_geng_shen';
export * from './ai_hao_zhao_ling';
export * from './bao_zou_ge_bu_lin';
export * from './xin_shou_cun';
export * from './zhang_yu_bo_shi';
export * from './yong_zhe_dou_e_long';
export * from './qi_xi_mi_an_lu';
