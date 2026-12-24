/**
 * Every recording the build uses, with the part of it we keep, in seconds.
 * Entries under one name are variants. Freesound entries are [sound id, user id, from, to].
 */
export type Cut = [sound: number, user: number, from: number, to: number]

/** Tuned recordings, whose pitch the fetch script measures. */
export const TUNED: Record<string, Cut[]> = {
  bansuri: [
    [490822, 10350281, 1.45, 2.3],
    [490826, 10350281, 1.05, 2.6],
    [490818, 10350281, 6.2, 11.2],
    [490817, 10350281, 1.2, 7.8],
    [490819, 10350281, 3.72, 4.82],
    [490823, 10350281, 6.6, 9.3],
    [490816, 10350281, 6.0, 7.4],
    [490824, 10350281, 2.1, 4.5]
  ],
  sarangi: [
    [167023, 1, 0.6, 4.1],
    [816126, 17630533, 4.0, 5.85],
    [816126, 17630533, 8.85, 9.95],
    [167088, 1, 0.6, 4.1]
  ],
  harmonium: [
    [330410, 1089898, 73.0, 77.2],
    [330410, 1089898, 100.87, 105.07],
    [330410, 1089898, 130.17, 134.37],
    [330410, 1089898, 154.73, 158.93],
    [330410, 1089898, 180.52, 184.72],
    [330410, 1089898, 210.55, 214.75],
    [330410, 1089898, 240.75, 244.95],
    [330410, 1089898, 271.45, 275.65],
    [330410, 1089898, 302.85, 307.05],
    [330410, 1089898, 330.05, 334.25],
    [330410, 1089898, 356.22, 360.42]
  ],
  airhorn: [[371450, 6165769, 11.77, 11.97]],
  tanpura: [[148850, 1558892, 0, 22.7]]
}

/** Recordings used as they are, apart from trimming. */
export const RECORDINGS: Record<string, Cut[]> = {
  fxPistol: [
    [391846, 5937039, 0, 1.6],
    [392229, 5937039, 0, 1.6],
    [402789, 7111288, 1.2, 2.7]
  ],
  fxSmg: [
    [390663, 5937039, 0, 0.9],
    [258198, 4675419, 0, 0.24]
  ],
  fxShotgun: [
    [405504, 6142149, 0, 2.3],
    [473846, 6142149, 0, 2]
  ],
  fxMinigun: [
    [557595, 9159316, 0.08, 4.78],
    [85246, 1190141, 0.05, 2.08]
  ],
  fxRifle: [
    [881733, 7157894, 0, 1.4],
    [855655, 7157894, 0, 1.6]
  ],
  fxSniper: [
    [514228, 7542558, 0, 2.5],
    [431838, 6138164, 0.95, 3]
  ],
  fxRevolver: [
    [683175, 3692246, 0, 1.6],
    [541818, 9250976, 0, 1.2]
  ],
  fxRocket: [
    [675773, 2524442, 0, 1.9],
    [521377, 10847299, 0, 1.4]
  ],
  fxFire: [[779877, 1661766, 8, 17]],
  fxDry: [
    [725402, 7157894, 0, 0.4],
    [119168, 1883289, 0.36, 0.72]
  ],
  fxReload: [
    [647557, 5489100, 0.55, 2.75],
    [363168, 5487341, 0, 2]
  ],
  fxRicochet: [
    [30932, 15696, 0, 0.53],
    [30932, 15696, 0.96, 1.6],
    [30932, 15696, 1.6, 2.35],
    [392975, 5937039, 0, 0.7]
  ],
  fxPunch: [
    [383883, 7146007, 3.44, 3.8],
    [383883, 7146007, 5.76, 6.15],
    [383883, 7146007, 11.06, 11.5],
    [383883, 7146007, 18.5, 19.05],
    [383882, 7146007, 1.43, 1.85]
  ],
  fxWhoosh: [
    [427979, 2247456, 3.4, 3.75],
    [427979, 2247456, 6.8, 7.15],
    [427979, 2247456, 10.2, 10.6],
    [427979, 2247456, 11.4, 11.75]
  ],
  fxCane: [[719636, 15601358, 0, 0.5]],
  fxFall: [
    [417994, 7482766, 0.2, 1.6],
    [504626, 4437257, 0.3, 1.5]
  ],
  fxCrash: [
    [592388, 11537497, 0, 2.1],
    [237375, 1502374, 0.38, 3.4],
    [420356, 7614679, 0, 2.2]
  ],
  fxClank: [
    [151624, 71257, 0, 0.5],
    [807438, 3797507, 0, 0.6]
  ],
  fxScrape: [
    [877948, 19181807, 0.88, 1.75],
    [877948, 19181807, 2.0, 2.55],
    [580468, 4898018, 1.2, 2.4]
  ],
  fxGlass: [
    [233607, 3610778, 0.12, 1],
    [267889, 5025429, 0, 0.85],
    [115916, 1282583, 3.88, 5.7]
  ],
  fxBoom: [
    [165910, 1445941, 0.75, 5.5],
    [482993, 8836484, 0, 3.8],
    [609588, 1038806, 0, 1.6]
  ],
  fxSplash: [
    [524524, 6605732, 3.3, 4.45],
    [524524, 6605732, 7.75, 9.1],
    [524524, 6605732, 10.25, 11.6]
  ],
  fxDoorOpen: [
    [50697, 179538, 0.03, 0.62],
    [488056, 4763661, 0.03, 0.7]
  ],
  fxDoorClose: [
    [842579, 13307919, 0.1, 0.6],
    [488052, 4763661, 0, 0.55],
    [213563, 1798141, 0.25, 1.1]
  ],
  fxStarter: [[401558, 5820033, 0, 2.4]],
  fxHorn: [
    [349922, 2866779, 1.44, 2.02],
    [349922, 2866779, 2.5, 3.06]
  ],
  fxBus: [[451697, 612689, 1.28, 2.65]],
  fxCycle: [
    [485072, 9616576, 18, 20],
    [405572, 5197114, 2.44, 4]
  ],
  fxTemple: [
    [466652, 9226170, 0.5, 4.7],
    [466652, 9226170, 13.4, 17.7]
  ],
  fxMoo: [
    [163727, 1661766, 0.25, 2.5],
    [513565, 2898771, 6.9, 9.6]
  ],
  fxBark: [
    [495658, 7932944, 0, 0.75],
    [495658, 7932944, 1.25, 1.95],
    [495658, 7932944, 3.28, 3.95],
    [277058, 4486188, 0, 0.35],
    [625501, 13366994, 0.6, 1.2]
  ],
  fxWings: [[689998, 2247456, 1.1, 3.9]],
  fxCoo: [
    [701282, 1629501, 9.15, 11.6],
    [701282, 1629501, 17.7, 18.75]
  ],
  fxPeacock: [
    [688203, 2247456, 0.3, 2.2],
    [646948, 582848, 0.7, 2.6],
    [810711, 1481531, 1, 2.6]
  ],
  fxGasp: [
    [346213, 6228432, 0.4, 1.25],
    [346213, 6228432, 2.44, 3.1],
    [346213, 6228432, 3.74, 4.65],
    [346213, 6228432, 8.04, 8.75],
    [729308, 10497906, 13.9, 14.65]
  ],
  fxShout: [
    [527740, 6652872, 0, 0.62],
    [527737, 6652872, 8.8, 9.75],
    [527737, 6652872, 15.05, 15.95],
    [527737, 6652872, 5.5, 6.3]
  ],
  fxCheer: [[267248, 5052946, 0.05, 4.3]],
  fxStep: [
    [554380, 12197305, 0.53, 0.74],
    [554380, 12197305, 4.27, 4.45],
    [554380, 12197305, 6.07, 6.28],
    [554380, 12197305, 8.34, 8.52],
    [554380, 12197305, 10.56, 10.77],
    [554380, 12197305, 11.24, 11.4]
  ],
  fxSlush: [
    [611278, 13504080, 0.38, 0.7],
    [611278, 13504080, 1.59, 1.95],
    [611278, 13504080, 4.9, 5.1],
    [611278, 13504080, 6, 6.2],
    [611278, 13504080, 9.45, 9.6]
  ],
  fxHeel: [
    [813622, 16752880, 2.2, 2.6],
    [813622, 16752880, 1.03, 1.4]
  ],
  fxCoins: [
    [400116, 685248, 0.45, 1.25],
    [336481, 5866833, 0, 0.9]
  ],
  fxCamera: [
    [871470, 14923891, 0, 0.4],
    [520684, 10067806, 0.78, 1.1]
  ],
  fxSkid: [[71739, 995351, 5.5, 12]],
  fxKoel: [
    [460466, 923357, 0.1, 0.95],
    [460466, 923357, 2.15, 3.1],
    [460466, 923357, 4.95, 5.95]
  ],
  bedTraffic: [[585731, 3288322, 42, 70]],
  bedCrowd: [[453005, 1441734, 0, 20.5]],
  bedWater: [[318064, 4457609, 6, 34]],
  bedBirds: [
    [690626, 15050538, 6, 34],
    [508976, 3662372, 30, 58]
  ],
  bedNight: [[479041, 1661766, 60, 88]],
  bedTemple: [[34870, 311859, 0, 29.9]],
  bedWild: [[156414, 1661766, 40, 68]],
  bedAirport: [
    [438125, 2524442, 58, 86],
    [535074, 1545403, 2, 30]
  ],
  enBullet: [[159326, 2870564, 4, 24]],
  enBulletRev: [[274962, 2251150, 4, 8]],
  enBike: [[361407, 1481531, 8, 12]],
  enBikeRev: [[361407, 1481531, 21, 25]],
  enScooter: [[448131, 2573247, 7.5, 10.5]],
  enScooterRev: [[448131, 2573247, 3, 6]],
  enAuto: [[353664, 4762007, 11, 16]],
  enPetrol: [[369053, 1535801, 1, 5]],
  enDiesel: [[522225, 9250976, 1, 5]],
  enSports: [[457560, 6253486, 1.2, 4.5]],
  enHeavy: [[435656, 2347916, 12, 16]],
  enTractor: [[637883, 612689, 6, 10]],
  enBoat: [[690161, 938246, 11, 15]],
  enProp: [[607776, 13395205, 0, 4]],
  conch: [[746592, 2251150, 0, 8.6]],
  dholakbass: [[536872, 8738244, 0, 1.2]],
  fingercym: [[175932, 3266433, 0.02, 1.4]],
  manjira: [[439616, 737466, 0.12, 5]],
  chime: [[212541, 3365063, 0, 5.9]],
  ghungroo: [
    [700521, 1420533, 0.66, 1.6],
    [700521, 1420533, 1.95, 3.0],
    [700521, 1420533, 3.23, 4.4],
    [700521, 1420533, 4.73, 5.9]
  ]
}

/** Instrument samples from open-source libraries on GitHub, all CC0. */
export const FILES: Record<
  string,
  {
    repo: string
    folder: string
    files: string[]
    tuned?: boolean
    layers?: boolean | number
    seconds?: number
  }
> = {
  darbuka: {
    repo: 'sgossner/VCSL',
    folder: 'master/Membranophones/Struck Membranophones/Darbuka',
    files: [
      'Darbuka_1_hit_vl2_rr1.wav',
      'Darbuka_1_hit_vl2_rr2.wav',
      'Darbuka_2_hit_vl2_rr1.wav',
      'Darbuka_2_hit_vl2_rr2.wav',
      'Darbuka_3_hit_vl2_rr1.wav',
      'Darbuka_3_hit_vl2_rr2.wav',
      'Darbuka_4_hit_vl2_rr1.wav',
      'Darbuka_4_hit_vl2_rr2.wav',
      'Darbuka_5_hit_vl2_rr1.wav',
      'Darbuka_5_hit_vl2_rr2.wav'
    ],
    layers: 1.0,
    seconds: 1.5
  },
  conga: {
    repo: 'sgossner/VCSL',
    folder: 'master/Membranophones/Struck Membranophones/Conga',
    files: [
      'Conga_HitN_v3_rr1_Sum.wav',
      'Conga_HitN_v3_rr2_Sum.wav',
      'Quinto_HitN_v3_rr1_Sum.wav',
      'Quinto_HitN_v3_rr2_Sum.wav',
      'Quinto_HitFM1_v2_rr1_Sum.wav',
      'Quinto_HitFM1_v2_rr2_Sum.wav',
      'Tumba_HitN_v4_rr1_Sum.wav',
      'Tumba_HitN_v4_rr2_Sum.wav'
    ],
    seconds: 1.5
  },
  frame: {
    repo: 'sgossner/VCSL',
    folder: 'master/Membranophones/Struck Membranophones/Frame Drum',
    files: [
      'HDrumL_Hit_v3_rr1_Sum.wav',
      'HDrumL_Hit_v3_rr2_Sum.wav',
      'HDrumS_Hit_v3_rr1_Sum.wav',
      'HDrumS_Hit_v3_rr2_Sum.wav'
    ],
    seconds: 2
  },
  bassdrum: {
    repo: 'sgossner/VCSL',
    folder: 'master/Membranophones/Struck Membranophones/Bass Drum 1',
    files: [
      'BDrumNew_hit_v7_rr1_Sum.wav',
      'BDrumNew_hit_v7_rr2_Sum.wav',
      'BDrumNew_hit_v5_rr1_Sum.wav',
      'BDrumNew_hit_v5_rr2_Sum.wav'
    ],
    seconds: 2.5
  },
  claps: {
    repo: 'sgossner/VCSL',
    folder: 'master/Idiophones/Struck Idiophones/Claps',
    files: [
      'Clap_rr1.wav',
      'Clap_rr2.wav',
      'Clap_rr3.wav',
      'Clap_rr4.wav',
      'Clap_rr5.wav',
      'Clap_rr6.wav'
    ],
    seconds: 1
  },
  claves: {
    repo: 'sgossner/VCSL',
    folder: 'master/Idiophones/Struck Idiophones/Claves',
    files: ['Claves1_Hit_v3_rr1_Mid.wav', 'Claves2_Hit_v3_rr1_Mid.wav'],
    seconds: 0.6
  },
  wood: {
    repo: 'sgossner/VCSL',
    folder: 'master/Idiophones/Struck Idiophones/Woodblock',
    files: ['wood_click_f_rr1.wav', 'wood_click_f_rr2.wav'],
    seconds: 0.6
  },
  tambourine: {
    repo: 'sgossner/VCSL',
    folder: 'master/Idiophones/Struck Idiophones/Tambourine 1',
    files: [
      'Tamb1_Hit_v2_rr1_Mid.wav',
      'Tamb1_Hit_v1_rr1_Mid.wav',
      'Tamb1_Shake_rr1_Mid.wav',
      'Tamb1_Shake_rr2_Mid.wav'
    ],
    seconds: 1
  },
  shaker: {
    repo: 'sgossner/VCSL',
    folder: 'master/Idiophones/Struck Idiophones/Shaker, Small',
    files: [
      'Mid_ShakerHighFaster_Down_rr1.wav',
      'Mid_ShakerHighFaster_Down_rr2.wav',
      'Mid_ShakerHighFaster_Up_rr1.wav',
      'Mid_ShakerHighFaster_Up_rr2.wav'
    ],
    seconds: 0.5
  },
  nepalbell: {
    repo: 'sgossner/VCSL',
    folder: 'master/Idiophones/Struck Idiophones/Hand Bells, Nepalese',
    files: ['HB_1.wav', 'HB_2.wav', 'HB_3.wav'],
    seconds: 6,
    tuned: true
  },
  gong: {
    repo: 'sgossner/VCSL',
    folder: 'master/Idiophones/Struck Idiophones/Gong 1',
    files: ['gong_mf.wav'],
    seconds: 7
  },
  cymswell: {
    repo: 'sgossner/VCSL',
    folder: 'master/Idiophones/Struck Idiophones/Suspended Cymbal 1',
    files: ['susCymb1_cresc_2s.wav', 'susCymb1_cresc_4s.wav'],
    seconds: 6
  },
  erhu: {
    repo: 'sfzinstruments/aliexpress-erhu',
    folder: 'main/Samples/sus',
    files: [
      'erhu_d5_sus_rr1.wav',
      'erhu_e5_sus_rr1.wav',
      'erhu_gb5_sus_rr1.wav',
      'erhu_ab5_sus_rr1.wav',
      'erhu_bb5_sus_rr1.wav',
      'erhu_c6_sus_rr1.wav',
      'erhu_d6_sus_rr1.wav',
      'erhu_e6_sus_rr1.wav',
      'erhu_gb6_sus_rr1.wav',
      'erhu_ab6_sus_rr1.wav'
    ],
    tuned: true,
    seconds: 6
  },
  guitar: {
    repo: 'sfzinstruments/karoryfer.black-and-green-guitars',
    folder: 'main/Samples/black/ord',
    files: [
      'twang_e3_f_rr1.wav',
      'twang_e3_f_rr2.wav',
      'twang_g3_f_rr1.wav',
      'twang_g3_f_rr2.wav',
      'twang_bb3_f_rr1.wav',
      'twang_bb3_f_rr2.wav',
      'twang_db4_f_rr1.wav',
      'twang_db4_f_rr2.wav',
      'twang_e4_f_rr1.wav',
      'twang_e4_f_rr2.wav',
      'twang_g4_f_rr1.wav',
      'twang_g4_f_rr2.wav',
      'twang_bb4_f_rr1.wav',
      'twang_bb4_f_rr2.wav',
      'twang_db5_f_rr1.wav',
      'twang_db5_f_rr2.wav',
      'twang_e5_f_rr1.wav',
      'twang_e5_f_rr2.wav',
      'twang_g5_f_rr1.wav',
      'twang_g5_f_rr2.wav',
      'twang_bb5_f_rr1.wav',
      'twang_bb5_f_rr2.wav',
      'twang_db6_f_rr1.wav',
      'twang_db6_f_rr2.wav'
    ],
    tuned: true,
    seconds: 5
  },
  bass: {
    repo: 'sfzinstruments/karoryfer.growlybass',
    folder: 'master/sustain',
    files: [
      'db2_f_rr1.wav',
      'db2_f_rr2.wav',
      'e2_f_rr1.wav',
      'e2_f_rr2.wav',
      'gb2_f_rr1.wav',
      'gb2_f_rr2.wav',
      'a2_f_rr1.wav',
      'a2_f_rr2.wav',
      'c3_f_rr1.wav',
      'c3_f_rr2.wav',
      'eb3_f_rr1.wav',
      'eb3_f_rr2.wav',
      'gb3_f_rr1.wav',
      'gb3_f_rr2.wav'
    ],
    tuned: true,
    seconds: 3
  },
  kick: {
    repo: 'sfzinstruments/virtuosity_drums',
    folder: 'master/Samples/kickmic/kick',
    files: [
      'kickmic_kick_snoff_vl4_rr1.flac',
      'kickmic_kick_snoff_vl4_rr2.flac',
      'kickmic_kick_snoff_vl4_rr3.flac'
    ],
    seconds: 1
  },
  snare: {
    repo: 'sfzinstruments/virtuosity_drums',
    folder: 'master/Samples/mid/snare',
    files: [
      'mid_snare_center_vl33.flac',
      'mid_snare_center_vl34.flac',
      'mid_snare_center_vl35.flac'
    ],
    seconds: 1
  },
  ghost: {
    repo: 'sfzinstruments/virtuosity_drums',
    folder: 'master/Samples/mid/snare',
    files: ['mid_snare_center_vl12.flac', 'mid_snare_center_vl13.flac'],
    seconds: 0.6
  },
  hat: {
    repo: 'sfzinstruments/virtuosity_drums',
    folder: 'master/Samples/oh/hh',
    files: [
      'oh_hh_closed_vl3_rr1.flac',
      'oh_hh_closed_vl3_rr2.flac',
      'oh_hh_closed_vl4_rr1.flac',
      'oh_hh_closed_vl4_rr2.flac'
    ],
    seconds: 0.5
  },
  hatopen: {
    repo: 'sfzinstruments/virtuosity_drums',
    folder: 'master/Samples/oh/hh',
    files: ['oh_hh_half_vl4_rr1.flac', 'oh_hh_half_vl4_rr2.flac'],
    seconds: 1.5
  },
  ride: {
    repo: 'sfzinstruments/virtuosity_drums',
    folder: 'master/Samples/oh/ride',
    files: ['oh_ride_ride_vl3_rr1.flac', 'oh_ride_ride_vl3_rr2.flac'],
    seconds: 2.5
  },
  crash: {
    repo: 'sfzinstruments/virtuosity_drums',
    folder: 'master/Samples/oh/crash',
    files: ['oh_crash_crash_vl3_rr1.flac', 'oh_crash_crash_vl3_rr2.flac'],
    seconds: 3.5
  },
  tom: {
    repo: 'sfzinstruments/virtuosity_drums',
    folder: 'master/Samples/mid/ltom',
    files: ['mid_ltom_center_vl15.flac', 'mid_ltom_center_vl16.flac'],
    seconds: 1.5
  }
}
