import techBellettGtImg from '../assets/images/tech_bellett_gt_1798186210873.webp';
import techBluebird310Img from '../assets/images/tech_bluebird_310_1798186210584.webp';
import techBluebird610Img from '../assets/images/tech_bluebird_610_1798192517071.jpg';
import techCelicaLbImg from '../assets/images/tech_celica_lb_1798192517718.jpg';
import techChaserGx61Img from '../assets/images/tech_chaser_gx61_1798193025275.jpg';
import techCityTurbo2Img from '../assets/images/tech_city_turbo2_1798193022140.jpg';
import techCivicSb1Img from '../assets/images/tech_civic_sb1_1798192515634.jpg';
import techCorollaKe10Img from '../assets/images/tech_corolla_ke10_1798186035930.webp';
import techCosmoSportImg from '../assets/images/tech_cosmo_sport_1798186037756.webp';
import techCrownRsImg from '../assets/images/tech_crown_rs_1798186213366.webp';
import techDatsun120Img from '../assets/images/tech_datsun_120_1798170724936.webp';
import techDatsun240zImg from '../assets/images/tech_datsun_240z_1798170726022.webp';
import techDatsun510Img from '../assets/images/tech_datsun_510_1798186037306.webp';
import techHakosukaGtrImg from '../assets/images/tech_hakosuka_gtr_1798186041023.webp';
import techHiluxRn10Img from '../assets/images/tech_hilux_rn10_1798186214902.webp';
import techHiluxRn20Img from '../assets/images/tech_hilux_rn20_1798192517323.jpg';
import techHondaS600Img from '../assets/images/tech_honda_s600_1798186036208.webp';
import techKenmeriGtrImg from '../assets/images/tech_kenmeri_gtr_1798192518208.jpg';
import techMazdaRx3Img from '../assets/images/tech_mazda_rx3_1798192516615.jpg';
import techPublicaP10Img from '../assets/images/tech_publica_p10_1798170723377.webp';
import techRx7FbImg from '../assets/images/tech_rx7_fb_1798193023101.jpg';
import techSkylineDr30Img from '../assets/images/tech_skyline_dr30_1798193025347.jpg';
import techSkylineS54Img from '../assets/images/tech_skyline_s54_1798186212147.webp';
import techSports800Img from '../assets/images/tech_sports_800_1798170725946.webp';
import techSubaru360Img from '../assets/images/tech_subaru_360_1798186214036.webp';
import techSupraA60Img from '../assets/images/tech_supra_a60_1798193023923.jpg';
import techToyota2000gtImg from '../assets/images/tech_toyota_2000gt_1798186040564.webp';
import techAe86TruenoImg from '../assets/images/tech_ae86_trueno_1798272214636.jpg';
import techGalantVr4Img from '../assets/images/tech_galant_vr4_1798272215873.jpg';
import techRx7FcImg from '../assets/images/tech_rx7_fc_1798272214647.jpg';
import techSilviaS13Img from '../assets/images/tech_silvia_s13_1798272217036.jpg';
import techSkylineR32GtrImg from '../assets/images/tech_skyline_r32_gtr_1798272215766.jpg';
import techCivicEg6Img from '../assets/images/tech_civic_eg6_1798275071095.jpg';
import techRx7FdImg from '../assets/images/tech_rx7_fd_1798275072513.jpg';
import techImprezaGc8Img from '../assets/images/tech_impreza_gc8_1798275072030.jpg';
import techHondaNsxImg from '../assets/images/tech_honda_nsx_1798275072723.jpg';
import techSkylineR33GtrImg from '../assets/images/tech_skyline_r33_gtr_1798275072998.jpg';
import techCivicEk9Img from '../assets/images/tech_civic_ek9_1798276231187.jpg';
import techSilviaS15Img from '../assets/images/tech_silvia_s15_1798276230255.jpg';
import techLancerEvo6Img from '../assets/images/tech_lancer_evo6_1798276231324.jpg';
import techHondaS2000Img from '../assets/images/tech_honda_s2000_1798276232805.jpg';
import techSkylineR34GtrImg from '../assets/images/tech_skyline_r34_gtr_1798276232652.jpg';
import { CarBaseSpecs } from '../types/game';

/** 2.5D студийные рендеры карточек для всех 42 автомобилей (3/4 спереди-слева на тёмном фоне #151c26) */
export const CAR_RENDER_IMAGES: Record<CarBaseSpecs['bodyStyle'], string> = {
  publica_p10: techPublicaP10Img,
  datsun_120: techDatsun120Img,
  sports800: techSports800Img,
  datsun_240z: techDatsun240zImg,
  honda_s600: techHondaS600Img,
  ke10: techCorollaKe10Img,
  datsun510: techDatsun510Img,
  cosmo_sport: techCosmoSportImg,
  hakosuka: techHakosukaGtrImg,
  toyota_2000gt: techToyota2000gtImg,
  bluebird_310: techBluebird310Img,
  crown_rs: techCrownRsImg,
  bellett_gt: techBellettGtImg,
  skyline_s54: techSkylineS54Img,
  hilux_68: techHiluxRn10Img,
  subaru_360: techSubaru360Img,
  civic_sb1: techCivicSb1Img,
  mazda_rx3: techMazdaRx3Img,
  bluebird_610: techBluebird610Img,
  hilux_rn20: techHiluxRn20Img,
  celica_lb: techCelicaLbImg,
  kenmeri_gtr: techKenmeriGtrImg,
  city_turbo2: techCityTurbo2Img,
  rx7_fb: techRx7FbImg,
  chaser_gx61: techChaserGx61Img,
  supra_a60: techSupraA60Img,
  skyline_dr30: techSkylineDr30Img,
  ae86_trueno: techAe86TruenoImg,
  rx7_fc: techRx7FcImg,
  silvia_s13: techSilviaS13Img,
  galant_vr4: techGalantVr4Img,
  skyline_r32_gtr: techSkylineR32GtrImg,
  civic_eg6: techCivicEg6Img,
  rx7_fd: techRx7FdImg,
  impreza_gc8: techImprezaGc8Img,
  honda_nsx: techHondaNsxImg,
  skyline_r33_gtr: techSkylineR33GtrImg,
  civic_ek9: techCivicEk9Img,
  silvia_s15: techSilviaS15Img,
  lancer_evo6: techLancerEvo6Img,
  honda_s2000: techHondaS2000Img,
  skyline_r34_gtr: techSkylineR34GtrImg,
};
