/* Bloquitos — window « Physical data » (button of the Paramètres tab): properties of solids and fluids, typical
 * ranges and constants, put in Paramètres as lines « name = value [unit]  % where it comes from ».
 *
 * A property of a fluid is a curve against temperature: the value at one temperature, or the mean between two
 * (the average of the curve). A typical range has a slider and zones that say what each value stands for; it
 * gives nothing until it is touched. The data and the texts of the window are here ([fr, en, es]); each card
 * names its source. Tables of the fluids: CoolProp 8.2 at 1 atm, every 2 °C, linear in between.
 * tests/physdata.test.js reads every line it can write, in the three languages. */
'use strict';
(function () {
  const BQ = globalThis.BQ = globalThis.BQ || {};
  const D = {"eau":{"lo":0,"st":2,"lam":[0.5557,0.5607,0.5655,0.5701,0.5745,0.5788,0.5829,0.5869,0.5907,0.5944,0.598,0.6015,0.6049,0.6081,0.6113,0.6144,0.6174,0.6203,0.6231,0.6258,0.6285,0.6311,0.6336,0.636,0.6383,0.6406,0.6428,0.645,0.647,0.6491,0.651,0.6529,0.6547,0.6564,0.6581,0.6598,0.6613,0.6628,0.6643,0.6657,0.667,0.6683,0.6695,0.6706,0.6717,0.6728,0.6738,0.6747,0.6756,0.6764,0.6772],"rho":[999.84,999.94,999.97,999.94,999.85,999.7,999.5,999.25,998.95,998.6,998.21,997.77,997.3,996.79,996.24,995.65,995.03,994.37,993.69,992.97,992.22,991.44,990.63,989.79,988.93,988.04,987.12,986.17,985.21,984.21,983.2,982.16,981.09,980.0,978.9,977.76,976.61,975.44,974.24,973.03,971.79,970.53,969.26,967.96,966.64,965.31,963.96,962.58,961.19,959.78,958.38],"cp":[4219.4,4213.0,4207.5,4202.8,4198.7,4195.2,4192.2,4189.6,4187.4,4185.6,4184.1,4182.8,4181.8,4180.9,4180.3,4179.8,4179.5,4179.3,4179.2,4179.3,4179.4,4179.6,4180.0,4180.3,4180.8,4181.3,4181.9,4182.6,4183.3,4184.1,4185.0,4185.9,4186.8,4187.8,4188.9,4190.1,4191.3,4192.5,4193.9,4195.3,4196.8,4198.3,4199.9,4201.6,4203.4,4205.2,4207.1,4209.1,4211.2,4213.4,4215.6],"mu":[1.791,1.674,1.567,1.471,1.385,1.306,1.234,1.168,1.108,1.053,1.002,0.9544,0.9107,0.8701,0.8324,0.7972,0.7644,0.7337,0.705,0.678,0.6527,0.6289,0.6065,0.5854,0.5654,0.5465,0.5287,0.5117,0.4957,0.4805,0.466,0.4523,0.4392,0.4267,0.4149,0.4035,0.3927,0.3824,0.3725,0.3631,0.3541,0.3454,0.3371,0.3291,0.3215,0.3142,0.3071,0.3004,0.2939,0.2876,0.2817]},"mer":{"lo":0,"st":2,"lam":[0.5694,0.5729,0.5763,0.5797,0.583,0.5863,0.5895,0.5926,0.5957,0.5987,0.6016,0.6045,0.6073,0.6101,0.6128,0.6155,0.6181,0.6206,0.6231,0.6255,0.6279,0.6302,0.6325,0.6347,0.6368,0.6389,0.641,0.6429,0.6449,0.6468,0.6486,0.6504,0.6521,0.6537,0.6554,0.6569,0.6584,0.6599,0.6613,0.6627,0.664,0.6653,0.6665,0.6677,0.6688,0.6699,0.6709,0.6719,0.6728,0.6737,0.6745],"rho":[1028.0,1027.9,1027.7,1027.5,1027.2,1027.0,1026.6,1026.3,1025.8,1025.4,1024.9,1024.4,1023.9,1023.3,1022.7,1022.0,1021.3,1020.6,1019.9,1019.1,1018.3,1017.5,1016.7,1015.8,1014.9,1014.0,1013.0,1012.1,1011.1,1010.0,1009.0,1007.9,1006.9,1005.8,1004.6,1003.5,1002.3,1001.1,999.93,998.71,997.47,996.21,994.94,993.64,992.34,991.01,989.67,988.32,986.94,985.56,984.15],"cp":[3991.1,3992.1,3993.0,3993.9,3994.7,3995.6,3996.4,3997.2,3998.0,3998.7,3999.5,4000.2,4000.9,4001.6,4002.4,4003.1,4003.8,4004.5,4005.2,4005.9,4006.7,4007.4,4008.2,4008.9,4009.7,4010.6,4011.4,4012.3,4013.1,4014.1,4015.0,4016.0,4017.0,4018.1,4019.2,4020.3,4021.5,4022.8,4024.1,4025.4,4026.8,4028.3,4029.8,4031.4,4033.1,4034.8,4036.6,4038.4,4040.3,4042.4,4044.4],"mu":[1.889,1.776,1.672,1.576,1.488,1.407,1.332,1.263,1.199,1.14,1.085,1.034,0.9867,0.9426,0.9014,0.8631,0.8273,0.7938,0.7625,0.7332,0.7057,0.6799,0.6556,0.6328,0.6113,0.5911,0.572,0.554,0.5369,0.5208,0.5055,0.491,0.4773,0.4642,0.4517,0.4399,0.4286,0.4178,0.4075,0.3977,0.3882,0.3791,0.3704,0.3621,0.354,0.3462,0.3387,0.3315,0.3244,0.3176,0.311]},
    "air":{"lo":-20,"st":2,"lam":[0.02281,0.02297,0.02312,0.02328,0.02344,0.02359,0.02375,0.0239,0.02405,0.02421,0.02436,0.02451,0.02467,0.02482,0.02497,0.02512,0.02527,0.02542,0.02557,0.02572,0.02587,0.02602,0.02617,0.02632,0.02647,0.02662,0.02677,0.02691,0.02706,0.02721,0.02735,0.0275,0.02765,0.02779,0.02794,0.02808,0.02823,0.02837,0.02852,0.02866,0.0288,0.02895,0.02909,0.02923,0.02938,0.02952,0.02966,0.0298,0.02994,0.03008,0.03023,0.03037,0.03051,0.03065,0.03079,0.03093,0.03107,0.0312,0.03134,0.03148,0.03162,0.03176,0.0319,0.03203,0.03217,0.03231,0.03244,0.03258,0.03272,0.03285,0.03299],"rho":[1.3956,1.3847,1.3738,1.3632,1.3527,1.3424,1.3322,1.3222,1.3124,1.3026,1.2931,1.2836,1.2743,1.2652,1.2561,1.2472,1.2385,1.2298,1.2213,1.2129,1.2046,1.1964,1.1883,1.1803,1.1725,1.1647,1.1571,1.1495,1.1421,1.1347,1.1274,1.1203,1.1132,1.1062,1.0993,1.0925,1.0858,1.0791,1.0725,1.066,1.0596,1.0533,1.047,1.0408,1.0347,1.0287,1.0227,1.0168,1.011,1.0052,0.99952,0.99388,0.9883,0.98279,0.97734,0.97195,0.96662,0.96135,0.95613,0.95097,0.94587,0.94082,0.93582,0.93088,0.92599,0.92115,0.91636,0.91162,0.90693,0.90229,0.8977],"cp":[1005.5,1005.5,1005.5,1005.5,1005.6,1005.6,1005.6,1005.6,1005.6,1005.7,1005.7,1005.7,1005.8,1005.8,1005.8,1005.9,1005.9,1006.0,1006.0,1006.1,1006.1,1006.2,1006.3,1006.3,1006.4,1006.5,1006.6,1006.7,1006.7,1006.8,1006.9,1007.0,1007.1,1007.2,1007.3,1007.4,1007.5,1007.7,1007.8,1007.9,1008.0,1008.2,1008.3,1008.4,1008.6,1008.7,1008.8,1009.0,1009.1,1009.3,1009.5,1009.6,1009.8,1010.0,1010.1,1010.3,1010.5,1010.7,1010.9,1011.0,1011.2,1011.4,1011.6,1011.8,1012.0,1012.2,1012.5,1012.7,1012.9,1013.1,1013.3],"mu":[0.0162,0.0163,0.01641,0.01651,0.01661,0.01671,0.01682,0.01692,0.01702,0.01712,0.01722,0.01732,0.01742,0.01752,0.01762,0.01772,0.01781,0.01791,0.01801,0.01811,0.01821,0.0183,0.0184,0.0185,0.01859,0.01869,0.01878,0.01888,0.01898,0.01907,0.01917,0.01926,0.01935,0.01945,0.01954,0.01964,0.01973,0.01982,0.01991,0.02001,0.0201,0.02019,0.02028,0.02037,0.02047,0.02056,0.02065,0.02074,0.02083,0.02092,0.02101,0.0211,0.02119,0.02128,0.02137,0.02146,0.02154,0.02163,0.02172,0.02181,0.0219,0.02198,0.02207,0.02216,0.02225,0.02233,0.02242,0.02251,0.02259,0.02268,0.02276]},"g20":{"lo":0,"st":2,"lam":[0.4841,0.4866,0.489,0.4914,0.4938,0.4962,0.4985,0.5008,0.5031,0.5054,0.5077,0.5099,0.5121,0.5143,0.5165,0.5186,0.5208,0.5229,0.525,0.527,0.5291,0.5311,0.5331,0.5351,0.537,0.539,0.5409,0.5428,0.5446,0.5465,0.5483,0.5501,0.5519,0.5537,0.5554,0.5571,0.5588,0.5605,0.5621,0.5637,0.5653,0.5669,0.5685,0.57,0.5715,0.573,0.5744,0.5759,0.5773,0.5787,0.58],"rho":[1029.1,1028.7,1028.3,1027.9,1027.4,1026.9,1026.4,1025.9,1025.3,1024.7,1024.1,1023.5,1022.8,1022.1,1021.3,1020.6,1019.8,1019.0,1018.2,1017.3,1016.4,1015.5,1014.6,1013.6,1012.6,1011.6,1010.6,1009.5,1008.4,1007.3,1006.2,1005.1,1003.9,1002.7,1001.5,1000.2,998.99,997.72,996.42,995.1,993.76,992.4,991.02,989.63,988.21,986.77,985.32,983.84,982.35,980.84,979.32],"cp":[3860.8,3864.3,3867.8,3871.3,3874.8,3878.3,3881.8,3885.4,3889.0,3892.6,3896.2,3899.8,3903.5,3907.1,3910.7,3914.4,3918.1,3921.7,3925.4,3929.1,3932.8,3936.4,3940.1,3943.8,3947.4,3951.1,3954.8,3958.4,3962.1,3965.7,3969.3,3972.9,3976.5,3980.1,3983.7,3987.3,3990.8,3994.3,3997.8,4001.3,4004.8,4008.2,4011.6,4015.0,4018.4,4021.7,4025.0,4028.3,4031.5,4034.7,4037.9],"mu":[3.178,2.955,2.753,2.57,2.403,2.25,2.111,1.984,1.868,1.761,1.662,1.572,1.489,1.412,1.341,1.276,1.215,1.159,1.107,1.058,1.013,0.9713,0.9321,0.8955,0.8613,0.8294,0.7994,0.7713,0.745,0.7202,0.6969,0.6749,0.6542,0.6347,0.6162,0.5987,0.5821,0.5664,0.5515,0.5373,0.5238,0.5109,0.4986,0.4869,0.4756,0.4648,0.4545,0.4445,0.4349,0.4257,0.4168]},"g30":{"lo":-10,"st":2,"lam":[0.4362,0.4381,0.4401,0.442,0.444,0.4459,0.4479,0.4498,0.4517,0.4536,0.4555,0.4574,0.4593,0.4612,0.463,0.4649,0.4668,0.4686,0.4704,0.4723,0.4741,0.4759,0.4777,0.4795,0.4813,0.483,0.4848,0.4865,0.4883,0.49,0.4917,0.4934,0.4951,0.4968,0.4985,0.5002,0.5018,0.5035,0.5051,0.5067,0.5084,0.51,0.5115,0.5131,0.5147,0.5162,0.5178,0.5193,0.5208,0.5223,0.5238,0.5253,0.5267,0.5282,0.5296,0.5311],"rho":[1047.5,1047.0,1046.6,1046.1,1045.5,1045.0,1044.4,1043.8,1043.2,1042.5,1041.8,1041.1,1040.4,1039.6,1038.8,1038.0,1037.2,1036.4,1035.5,1034.6,1033.7,1032.8,1031.8,1030.8,1029.8,1028.8,1027.8,1026.7,1025.6,1024.5,1023.4,1022.2,1021.1,1019.9,1018.7,1017.5,1016.2,1015.0,1013.7,1012.4,1011.1,1009.7,1008.4,1007.0,1005.7,1004.3,1002.8,1001.4,999.97,998.5,997.03,995.53,994.02,992.5,990.96,989.41],"cp":[3627.1,3633.3,3639.5,3645.7,3651.9,3658.1,3664.2,3670.3,3676.4,3682.5,3688.5,3694.5,3700.5,3706.4,3712.4,3718.3,3724.1,3729.9,3735.7,3741.5,3747.2,3752.9,3758.6,3764.2,3769.8,3775.4,3780.9,3786.3,3791.8,3797.2,3802.5,3807.9,3813.1,3818.4,3823.6,3828.7,3833.8,3838.9,3843.9,3848.9,3853.8,3858.7,3863.5,3868.3,3873.0,3877.7,3882.3,3886.9,3891.4,3895.9,3900.3,3904.6,3909.0,3913.2,3917.4,3921.5],"mu":[6.508,5.964,5.478,5.042,4.65,4.298,3.98,3.692,3.433,3.197,2.983,2.788,2.611,2.449,2.302,2.166,2.042,1.929,1.824,1.728,1.639,1.557,1.481,1.411,1.346,1.286,1.229,1.177,1.129,1.083,1.041,1.001,0.9642,0.9294,0.8967,0.866,0.8372,0.81,0.7843,0.76,0.7371,0.7154,0.6948,0.6752,0.6566,0.6388,0.6219,0.6058,0.5903,0.5755,0.5613,0.5476,0.5345,0.5218,0.5095,0.4977]},"g40":{"lo":-20,"st":2,"lam":[0.3945,0.396,0.3976,0.3991,0.4006,0.4022,0.4037,0.4053,0.4068,0.4084,0.4099,0.4114,0.413,0.4145,0.4161,0.4176,0.4192,0.4207,0.4222,0.4238,0.4253,0.4268,0.4284,0.4299,0.4314,0.4329,0.4345,0.436,0.4375,0.439,0.4405,0.442,0.4435,0.445,0.4465,0.448,0.4495,0.4509,0.4524,0.4539,0.4553,0.4568,0.4583,0.4597,0.4611,0.4626,0.464,0.4654,0.4668,0.4683,0.4697,0.4711,0.4724,0.4738,0.4752,0.4766,0.4779,0.4793,0.4806,0.4819,0.4833],"rho":[1066.7,1066.2,1065.6,1065.0,1064.4,1063.8,1063.2,1062.5,1061.8,1061.1,1060.4,1059.6,1058.9,1058.1,1057.2,1056.4,1055.5,1054.6,1053.7,1052.8,1051.9,1050.9,1049.9,1048.9,1047.9,1046.8,1045.8,1044.7,1043.6,1042.5,1041.4,1040.2,1039.0,1037.8,1036.6,1035.4,1034.2,1032.9,1031.7,1030.4,1029.1,1027.8,1026.5,1025.1,1023.8,1022.4,1021.0,1019.6,1018.2,1016.8,1015.4,1013.9,1012.5,1011.0,1009.5,1008.1,1006.6,1005.0,1003.5,1002.0,1000.5],"cp":[3344.3,3353.5,3362.6,3371.7,3380.8,3389.8,3398.8,3407.7,3416.6,3425.4,3434.2,3442.9,3451.6,3460.2,3468.8,3477.3,3485.8,3494.2,3502.5,3510.8,3519.0,3527.2,3535.3,3543.3,3551.3,3559.2,3567.1,3574.9,3582.6,3590.2,3597.8,3605.3,3612.8,3620.1,3627.4,3634.7,3641.8,3648.9,3655.9,3662.8,3669.7,3676.5,3683.2,3689.8,3696.3,3702.8,3709.2,3715.4,3721.7,3727.8,3733.8,3739.8,3745.6,3751.4,3757.1,3762.7,3768.2,3773.6,3778.9,3784.2,3789.3],"mu":[15.0,13.49,12.16,10.99,9.962,9.051,8.244,7.527,6.889,6.319,5.811,5.355,4.946,4.578,4.246,3.947,3.676,3.43,3.207,3.004,2.819,2.65,2.496,2.355,2.225,2.106,1.996,1.895,1.801,1.715,1.635,1.561,1.492,1.428,1.368,1.312,1.26,1.211,1.166,1.123,1.082,1.044,1.008,0.9742,0.9421,0.9116,0.8827,0.8552,0.8289,0.8039,0.78,0.757,0.735,0.7139,0.6935,0.6738,0.6548,0.6364,0.6186,0.6013,0.5844]},"g50":{"lo":-30,"st":2,"lam":[0.3589,0.36,0.3612,0.3624,0.3636,0.3647,0.3659,0.3671,0.3683,0.3695,0.3707,0.3719,0.3732,0.3744,0.3756,0.3768,0.378,0.3793,0.3805,0.3817,0.383,0.3842,0.3854,0.3867,0.3879,0.3891,0.3904,0.3916,0.3929,0.3941,0.3953,0.3966,0.3978,0.3991,0.4003,0.4015,0.4028,0.404,0.4052,0.4065,0.4077,0.4089,0.4101,0.4114,0.4126,0.4138,0.415,0.4162,0.4174,0.4186,0.4198,0.421,0.4222,0.4234,0.4245,0.4257,0.4269,0.428,0.4292,0.4303,0.4315,0.4326,0.4337,0.4349,0.436,0.4371],"rho":[1085.1,1084.6,1084.0,1083.4,1082.8,1082.2,1081.5,1080.9,1080.2,1079.4,1078.7,1077.9,1077.1,1076.3,1075.5,1074.6,1073.7,1072.8,1071.9,1071.0,1070.0,1069.0,1068.0,1067.0,1066.0,1064.9,1063.9,1062.8,1061.7,1060.5,1059.4,1058.2,1057.1,1055.9,1054.7,1053.4,1052.2,1051.0,1049.7,1048.4,1047.1,1045.8,1044.5,1043.2,1041.8,1040.5,1039.1,1037.8,1036.4,1035.0,1033.6,1032.2,1030.7,1029.3,1027.9,1026.4,1024.9,1023.5,1022.0,1020.5,1019.0,1017.5,1016.1,1014.5,1013.0,1011.5],"cp":[3027.0,3039.1,3051.2,3063.1,3075.1,3087.0,3098.8,3110.6,3122.3,3134.0,3145.7,3157.2,3168.7,3180.2,3191.6,3202.9,3214.1,3225.3,3236.4,3247.4,3258.4,3269.3,3280.1,3290.8,3301.5,3312.0,3322.5,3332.9,3343.2,3353.4,3363.6,3373.6,3383.5,3393.3,3403.1,3412.7,3422.3,3431.7,3441.0,3450.2,3459.3,3468.3,3477.2,3486.0,3494.6,3503.1,3511.6,3519.9,3528.0,3536.1,3544.0,3551.8,3559.4,3566.9,3574.3,3581.6,3588.7,3595.7,3602.5,3609.2,3615.8,3622.2,3628.4,3634.5,3640.5,3646.3],"mu":[41.77,36.55,32.09,28.28,25.0,22.18,19.74,17.62,15.78,14.18,12.78,11.55,10.47,9.518,8.676,7.93,7.267,6.677,6.15,5.679,5.257,4.877,4.535,4.226,3.946,3.693,3.463,3.254,3.063,2.888,2.729,2.582,2.447,2.323,2.209,2.103,2.005,1.915,1.83,1.751,1.678,1.61,1.545,1.485,1.428,1.375,1.324,1.277,1.232,1.189,1.148,1.109,1.071,1.036,1.001,0.9685,0.9367,0.906,0.8763,0.8475,0.8195,0.7923,0.7658,0.74,0.7147,0.69]}};
  // thermal diffusivity α = λ/(ρ·cp), in mm²/s: from the values of the same card
  const alpha = (l, r, c) => +(1e6 * l / (r * c)).toPrecision(3);
  for (const k in D) D[k].dif = D[k].lam.map((l, i) => 1e6 * l / (D[k].rho[i] * D[k].cp[i]));
  const li = () => ({ fr: 0, en: 1, es: 2 })[BQ.lang] || 0, tr = (x) => (Array.isArray(x) ? x[li()] : x);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const X = {
    title: ['Données physiques', 'Physical data', 'Datos físicos'], btn: ['Données physiques', 'Physical data', 'Datos físicos'],
    find: ['Chercher : aluminium, ressort, R…', 'Search: aluminium, spring, R…', 'Buscar: telgopor, resorte, R…'],
    none: ['Rien avec ce nom.', 'Nothing by that name.', 'No hay nada con ese nombre.'],
    one: ['À une température', 'At one temperature', 'A una temperatura'], avg: ['Moyenne entre deux', 'Mean between two', 'Valor medio entre dos'],
    from: ['De', 'From', 'De'], to: ['à', 'to', 'a'], back: ['Liste', 'List', 'Lista'],
    drag1: ['Cochez une propriété pour voir sa courbe. La température est la même pour toutes ; vous pouvez aussi déplacer le point.', 'Tick a property to see its curve. The temperature is the same for all; you can also drag the point.', 'Marca una propiedad para ver su curva. La temperatura es la misma para todas; también puedes arrastrar el punto.'],
    drag2: ['Cochez une propriété pour voir sa courbe. Les deux températures sont les mêmes pour toutes ; vous pouvez aussi déplacer les points.', 'Tick a property to see its curve. The two temperatures are the same for all; you can also drag the points.', 'Marca una propiedad para ver su curva. Las dos temperaturas son las mismas para todas; también puedes arrastrar los puntos.'],
    mean: ['moyenne', 'mean', 'media'], pick: ['à choisir', 'choose', 'elige'], typ: ['typique', 'typical', 'típico'],
    pct: ['Glycol (% en masse)', 'Glycol (% by mass)', 'Glicol (% en masa)'],
    ins: ['À insérer dans Paramètres', 'To insert in Parameters', 'Para insertar en Parámetros'],
    empty: ['Cochez une donnée : sa ligne apparaît ici.', 'Tick a value: its line shows here.', 'Marca un dato y su línea aparece aquí.'],
    go: ['Insérer', 'Insert', 'Insertar'], clear: ['Vider', 'Clear', 'Vaciar'],
    exists: ['{0} existe déjà.', '{0} already exists.', '{0} ya existe.'], rep: ['Remplacer sa ligne', 'Replace its line', 'Reemplazar su línea'], will: ['La ligne de {0} sera remplacée.', 'The line of {0} will be replaced.', 'Se reemplazará la línea de {0}.'], keep: ['Garder les deux', 'Keep both', 'Conservar las dos'],
    bad: ['Ce nom ne peut pas être utilisé.', 'This name cannot be used.', 'Ese nombre no se puede usar.'], twice: ['Nom répété.', 'Repeated name.', 'Nombre repetido.'],
    done: ['Insérées dans Paramètres : {0}', 'Inserted in Parameters: {0}', 'Insertadas en Parámetros: {0}'], act: ['insérer des données', 'insert data', 'insertar datos'],
    src: ['Source', 'Source', 'Fuente'], close: ['Fermer', 'Close', 'Cerrar'], del: ['Retirer', 'Remove', 'Quitar'], name: ['Nom du paramètre', 'Parameter name', 'Nombre del parámetro'],
    lim: ['Limites', 'Limits', 'Límites'], limc: ['Limites et changement d\'état', 'Limits and change of state', 'Límites y cambio de estado'],
    cmean: ['moyenne de {0} à {1} °C', 'mean from {0} to {1} °C', 'valor medio de {0} a {1} °C'],
  };
  const t = (k, ...a) => tr(X[k]).replace(/\{(\d)\}/g, (_, i) => a[i]);
  // properties: symbol, name, unit
  const PR = {
    lam: ['λ', ['Conductivité thermique', 'Thermal conductivity', 'Conductividad térmica'], 'W/(m·K)'], rho: ['ρ', ['Masse volumique', 'Density', 'Densidad'], 'kg/m³'],
    cp: ['cp', ['Chaleur massique', 'Specific heat', 'Calor específico'], 'J/(kg·K)'], dif: ['α', ['Diffusivité thermique', 'Thermal diffusivity', 'Difusividad térmica'], 'mm²/s'],
    mu: ['μ', ['Viscosité dynamique', 'Dynamic viscosity', 'Viscosidad dinámica'], 'mPa·s'],
  };
  const CEN = 'Çengel, Heat and Mass Transfer, appendix 1', TH = 'Règles Th-Bât, fascicule Matériaux', CPR = 'CoolProp 8.2, 1 atm';
  const sol = (id, n, sx, k, v, T, src) => ({ g: 0, id, n, sx, k, src, T, v: { lam: v[0], rho: v[1], cp: v[2], dif: alpha(...v) } });
  const ran = (id, n, k, src, rows, note) => ({ g: 2, id, n, k, src, rows, note });
  const IT = [
    sol('alu', ['Aluminium', 'Aluminium', 'Aluminio'], 'alu', 'aluminum metal', [237, 2702, 903], 27, CEN),
    sol('cu', ['Cuivre', 'Copper', 'Cobre'], ['cuivre', 'copper', 'cobre'], 'metal', [401, 8933, 385], 27, CEN),
    sol('acier', ['Acier au carbone', 'Carbon steel', 'Acero al carbono'], ['acier', 'steel', 'acero'], 'metal fer iron hierro', [60.5, 7854, 434], 27, CEN),
    sol('inox', ['Acier inoxydable 304', 'Stainless steel 304', 'Acero inoxidable 304'], 'inox', 'metal inox', [14.9, 7900, 477], 27, CEN),
    sol('laiton', ['Laiton', 'Brass', 'Latón'], ['laiton', 'brass', 'laton'], 'metal bronze bronce', [110, 8530, 380], 27, CEN),
    sol('beton', ['Béton', 'Concrete', 'Hormigón'], ['beton', 'concrete', 'hormigon'], 'cemento concreto ciment', [2, 2400, 1000], 10, TH),
    sol('brique', ['Terre cuite (brique)', 'Fired clay (brick)', 'Ladrillo (terracota)'], ['brique', 'brick', 'ladrillo'], '', [1.04, 2350, 1000], 10, TH),
    sol('verre', ['Verre', 'Glass', 'Vidrio'], ['verre', 'glass', 'vidrio'], 'ventana fenetre window', [1, 2500, 750], 10, TH),
    sol('platre', ['Plaque de plâtre', 'Plasterboard', 'Placa de yeso'], ['platre', 'plaster', 'yeso'], 'durlock ba13 placo', [0.25, 800, 1000], 10, TH),
    sol('bois', ['Bois résineux (pin, sapin)', 'Softwood (pine, fir)', 'Madera de pino'], ['bois', 'wood', 'madera'], '', [0.13, 450, 1600], 10, TH),
    sol('pse', ['Polystyrène expansé', 'Expanded polystyrene', 'Telgopor (poliestireno)'], ['PSE', 'EPS', 'telgopor'], 'telgopor tergopol styrofoam isolant aislante insulation icopor polystyrene pse eps', [0.042, 20, 1450], 10, TH),
    sol('laine', ['Laine de verre', 'Glass wool', 'Lana de vidrio'], ['laine', 'wool', 'lana'], 'isolant aislante insulation', [0.044, 18, 1030], 10, TH),
    sol('glace', ['Glace', 'Ice', 'Hielo'], ['glace', 'ice', 'hielo'], '', [1.88, 920, 2040], 0, CEN),
    { g: 1, id: 'eau', n: ['Eau', 'Water', 'Agua'], sx: ['eau', 'water', 'agua'], k: 'liquide liquido h2o', src: CPR },
    { g: 1, id: 'mer', n: ['Eau de mer', 'Sea water', 'Agua de mar'], sx: ['mer', 'sea', 'mar'], k: 'liquide liquido salt sel sal ocean lagon laguna', src: ['CoolProp 8.2 (MIT), 35 g de sel par kg', 'CoolProp 8.2 (MIT), 35 g of salt per kg', 'CoolProp 8.2 (MIT), 35 g de sal por kg'] },
    { g: 1, id: 'gly', n: ['Eau glycolée', 'Water with glycol', 'Agua con glicol'], sx: 'glycol', k: 'ethylene glycol etilenglicol antigel anticongelante', src: CPR },
    { g: 1, id: 'air', n: ['Air', 'Air', 'Aire'], sx: ['air', 'air', 'aire'], k: 'gaz gas', src: CPR },
    ran('h', ['Convection', 'Convection', 'Convección'], 'h coefficient echange intercambio aire agua air water', ['Incropera (intervalles) ; Engineers Edge et Engineering ToolBox (exemples)', 'Incropera (ranges); Engineers Edge and Engineering ToolBox (examples)', 'Incropera (rangos); Engineers Edge y Engineering ToolBox (ejemplos)'], [
      ['ng', 'h', ['Naturelle, dans l\'air', 'Natural, in air', 'Natural, en aire'], 2, 25, 'W/(m²·K)', ['air', 'air', 'aire'], [[4, ["Air presque immobile, faible écart de température", "Almost still air, small temperature difference", "Aire casi quieto, poca diferencia de temperatura"]], [10, ["Mur ou plaque tiède", "Warm wall or plate", "Pared o placa tibia"]], [25, ["Objet très chaud ou très petit", "Very hot or very small object", "Objeto muy caliente o muy pequeño"]]]],
      ['fg', 'h', ['Forcée, dans l\'air', 'Forced, in air', 'Forzada, en aire'], 25, 250, 'W/(m²·K)', ['airF', 'airF', 'aireF'], [[35, ["Vent ou ventilateur, 2 à 7 m/s", "Wind or fan, 2 to 7 m/s", "Viento o ventilador, de 2 a 7 m/s"]], [100, ["Air rapide sur une plaque", "Fast air over a plate", "Aire rápido sobre una placa"]], [250, ["Air rapide autour d'un tube", "Fast air around a tube", "Aire rápido alrededor de un tubo"]]]],
      ['nl', 'h', ['Naturelle, dans un liquide', 'Natural, in a liquid', 'Natural, en un líquido'], 50, 1000, 'W/(m²·K)', 'liq', [[100, ["Huile", "Oil", "Aceite"]], [350, ["Huile chaude, ou eau peu chauffée", "Hot oil, or gently heated water", "Aceite caliente, o agua poco calentada"]], [1000, ["Eau", "Water", "Agua"]]]],
      ['fl', 'h', ['Forcée, dans un liquide', 'Forced, in a liquid', 'Forzada, en un líquido'], 100, 20000, 'W/(m²·K)', 'liqF', [[500, ["Huile, ou eau très lente", "Oil, or very slow water", "Aceite, o agua muy lenta"]], [1200, ["Eau lente dans un tube", "Slow water in a pipe", "Agua lenta en un tubo"]], [5000, ["Eau dans un tube, débit courant", "Water in a pipe, usual flow", "Agua en un tubo, caudal habitual"]], [20000, ["Eau très rapide", "Very fast water", "Agua muy rápida"]]]],
      ['eb', 'h', ['Ébullition ou condensation', 'Boiling or condensation', 'Ebullición o condensación'], 2500, 100000, 'W/(m²·K)', ['eb', 'boil', 'eb'], [[10000, ["Ébullition douce, ou vapeur qui condense en film", "Gentle boiling, or steam condensing as a film", "Ebullición suave, o vapor que condensa en película"]], [50000, ["Ébullition forte", "Strong boiling", "Ebullición fuerte"]], [100000, ["Vapeur qui condense en gouttes", "Steam condensing as drops", "Vapor que condensa en gotas"]]]]]),
    ran('rc', ['Résistance de contact', 'Contact resistance', 'Resistencia de contacto'], 'thermique termica pate pasta', ['Çengel (intervalle) ; ThermoFluidCalc, d\'après Incropera, et nuclear-power.com (exemples)', 'Çengel (range); ThermoFluidCalc, after Incropera, and nuclear-power.com (examples)', 'Çengel (rango); ThermoFluidCalc, según Incropera, y nuclear-power.com (ejemplos)'], [
      ['rc', 'Rc', ['Entre deux solides, par m²', 'Between two solids, per m²', 'Entre dos sólidos, por m²'], 5e-6, 5e-4, 'm²·K/W', '', [[3e-05, ["Avec pâte thermique", "With thermal paste", "Con pasta térmica"]], [0.00015, ["À sec, aluminium ou cuivre bien serrés", "Dry, aluminium or copper pressed hard", "En seco, aluminio o cobre bien apretados"]], [0.0005, ["À sec, peu serrés, ou acier inoxydable", "Dry, lightly pressed, or stainless steel", "En seco, poco apretados, o acero inoxidable"]]]]]),
    ran('eps', ['Émissivité', 'Emissivity', 'Emisividad'], 'ε rayonnement radiacion radiation surface superficie pintura peinture', 'Engineering ToolBox, Emissivity Coefficients', [
      ['mp', 'ε', ['Métal poli', 'Polished metal', 'Metal pulido'], 0.02, 0.08, '', ['poli', 'polished', 'pulido'], [[0.035, ["Cuivre", "Copper", "Cobre"]], [0.06, ["Aluminium", "Aluminium", "Aluminio"]], [0.08, ["Acier", "Steel", "Acero"]]]],
      ['mo', 'ε', ['Métal oxydé', 'Oxidized metal', 'Metal oxidado'], 0.2, 0.8, '', ['oxyde', 'oxidized', 'oxidado'], [[0.35, ["Aluminium oxydé", "Oxidized aluminium", "Aluminio oxidado"]], [0.7, ["Acier inoxydable non poli", "Unpolished stainless steel", "Acero inoxidable sin pulir"]], [0.8, ["Cuivre ou acier très oxydés", "Heavily oxidized copper or steel", "Cobre o acero muy oxidados"]]]],
      ['br', 'ε', ['Brique, béton, verre', 'Brick, concrete, glass', 'Ladrillo, hormigón, vidrio'], 0.85, 0.95, '', ['mur', 'wall', 'pared'], [[0.91, ["Béton lisse", "Smooth concrete", "Hormigón liso"]], [0.95, ["Verre, brique, béton rugueux", "Glass, brick, rough concrete", "Vidrio, ladrillo, hormigón rugoso"]]]],
      ['pe', 'ε', ['Surface peinte', 'Painted surface', 'Superficie pintada'], 0.89, 0.96, '', ['peint', 'painted', 'pintada'], [[0.92, ["Époxy noire", "Black epoxy", "Epoxi negra"]], [0.96, ["Peinture à l'huile, toute couleur", "Oil paint, any colour", "Pintura al aceite, de cualquier color"]]]]]),
    // hydraulics and mechanics. « c »: values to tick, [key, symbol, text, value, unit, name]; an entry of one element is a heading
    { g: 2, id: 'cd', n: ['Débit d\'un orifice', 'Discharge of an orifice', 'Descarga de un orificio'], k: 'Cd coefficient decharge discharge descarga reservoir tank tanque trou hole agujero vidange torricelli', src: 'LMNO Engineering, Dally et al. (1993)', c: [
      ['v', 'Cd', ['Trou à bord vif', 'Sharp-edged hole', 'Agujero de borde vivo'], '0.61', '', ['Cd_vif', 'Cd_sharp', 'Cd_vivo']],
      ['a', 'Cd', ['Trou à bord arrondi', 'Rounded hole', 'Agujero de borde redondeado'], '0.98', '', ['Cd_arrondi', 'Cd_round', 'Cd_redondo']],
      ['t', 'Cd', ['Tube court', 'Short tube', 'Tubo corto'], '0.8', '', ['Cd_tube', 'Cd_tube', 'Cd_tubo']],
      ['r', 'Cd', ['Tube court rentrant dans le réservoir', 'Short tube reaching into the tank', 'Tubo corto que entra en el tanque'], '0.51', '', ['Cd_rentrant', 'Cd_reentrant', 'Cd_entrante']]] },
    { g: 2, id: 'ks', n: ['Pertes singulières', 'Minor losses', 'Pérdidas singulares'], k: 'K coefficient perte charge loss perdida carga tuyau pipe tuberia raccord fitting accesorio', src: ['Engineering ToolBox (coudes, vannes) ; Wassgren, Purdue (entrée, sortie)', 'Engineering ToolBox (elbows, valves); Wassgren, Purdue (entrance, exit)', 'Engineering ToolBox (codos, válvulas); Wassgren, Purdue (entrada, salida)'], c: [
      [['Coudes', 'Elbows', 'Codos']],
      ['c90', 'K', ['Coude à 90°, vissé', '90° elbow, threaded', 'Codo a 90°, roscado'], '1.5', '', ['K_coude', 'K_elbow', 'K_codo']],
      ['c9b', 'K', ['Coude à 90°, à brides', '90° elbow, flanged', 'Codo a 90°, con bridas'], '0.3', '', ['K_coudeB', 'K_elbowF', 'K_codoB']],
      ['c45', 'K', ['Coude à 45°, vissé', '45° elbow, threaded', 'Codo a 45°, roscado'], '0.4', '', ['K_coude45', 'K_elbow45', 'K_codo45']],
      [['Vannes', 'Valves', 'Válvulas']],
      ['bo', 'K', ['À boisseau sphérique, ouverte', 'Ball valve, open', 'Esférica, abierta'], '0.05', '', ['K_sph', 'K_ball', 'K_esf']],
      ['b1', 'K', ['À boisseau sphérique, fermée au tiers', 'Ball valve, one third closed', 'Esférica, cerrada un tercio'], '5.5', '', ['K_sph13', 'K_ball13', 'K_esf13']],
      ['b2', 'K', ['À boisseau sphérique, fermée aux deux tiers', 'Ball valve, two thirds closed', 'Esférica, cerrada dos tercios'], '200', '', ['K_sph23', 'K_ball23', 'K_esf23']],
      ['go', 'K', ['À opercule, ouverte', 'Gate valve, open', 'De compuerta, abierta'], '0.15', '', ['K_operc', 'K_gate', 'K_comp']],
      ['g2', 'K', ['À opercule, à moitié fermée', 'Gate valve, half closed', 'De compuerta, a medio cerrar'], '2.1', '', ['K_operc12', 'K_gate12', 'K_comp12']],
      ['g3', 'K', ['À opercule, fermée aux trois quarts', 'Gate valve, three quarters closed', 'De compuerta, cerrada tres cuartos'], '17', '', ['K_operc34', 'K_gate34', 'K_comp34']],
      ['gl', 'K', ['À soupape, ouverte', 'Globe valve, open', 'De globo, abierta'], '10', '', ['K_soup', 'K_globe', 'K_globo']],
      ['ar', 'K', ['Clapet anti-retour', 'Check valve', 'Antirretorno'], '2', '', ['K_clapet', 'K_check', 'K_ret']],
      [['Entrée et sortie du tuyau', 'Entrance and exit of the pipe', 'Entrada y salida del tubo']],
      ['ev', 'K', ['Entrée à bord vif', 'Sharp-edged entrance', 'Entrada de borde vivo'], '0.5', '', ['K_ent', 'K_in', 'K_ent']],
      ['ea', 'K', ['Entrée bien arrondie', 'Well-rounded entrance', 'Entrada bien redondeada'], '0.04', '', ['K_entA', 'K_inR', 'K_entR']],
      ['so', 'K', ['Sortie dans un réservoir', 'Exit into a tank', 'Salida a un tanque'], '1', '', ['K_sortie', 'K_out', 'K_sal']]] },
    ran('rug', ['Rugosité d\'un tuyau', 'Roughness of a pipe', 'Rugosidad de un tubo'], 'ε tuyau pipe tuberia pvc acier steel acero fonte iron hierro perte charge frottement friction friccion', ['Engineering ToolBox', 'Engineering ToolBox', 'Engineering ToolBox'], [
      ['e', 'ε', ['Hauteur des aspérités', 'Height of the roughness', 'Altura de las asperezas'], 0.0015, 4, 'mm', ['tuyau', 'pipe', 'tubo'], [[0.01, ['PVC, plastique, cuivre', 'PVC, plastic, copper', 'PVC, plástico, cobre'], 0.003], [0.1, ['Acier neuf', 'New steel', 'Acero nuevo'], 0.045], [0.2, ['Acier galvanisé', 'Galvanized steel', 'Acero galvanizado'], 0.15], [0.8, ['Fonte neuve', 'New cast iron', 'Hierro fundido nuevo'], 0.25], [4, ['Fonte usée, ou acier rouillé', 'Worn cast iron, or rusted steel', 'Hierro fundido gastado, o acero oxidado'], 1.5]]]]),
    { g: 2, id: 'mu', n: ['Frottement sec', 'Dry friction', 'Rozamiento seco'], k: 'μ μs μc coefficient frottement friction friccion adherence glissement adherencia deslizamiento coulomb', src: 'OpenStax, College Physics', c: [
      [['Caoutchouc sur béton sec', 'Rubber on dry concrete', 'Caucho sobre hormigón seco']],
      ['css', 'μs', ['Statique (adhérence)', 'Static (sticking)', 'Estático (adherencia)'], '1', '', ['μs_pneu', 'μs_tyre', 'μs_goma']],
      ['csc', 'μc', ['De glissement', 'Sliding', 'De deslizamiento'], '0.7', '', ['μc_pneu', 'μc_tyre', 'μc_goma']],
      [['Caoutchouc sur béton mouillé', 'Rubber on wet concrete', 'Caucho sobre hormigón mojado']],
      ['cms', 'μs', ['Statique (adhérence)', 'Static (sticking)', 'Estático (adherencia)'], '0.7', '', ['μs_pneuM', 'μs_tyreW', 'μs_gomaM']],
      ['cmc', 'μc', ['De glissement', 'Sliding', 'De deslizamiento'], '0.5', '', ['μc_pneuM', 'μc_tyreW', 'μc_gomaM']],
      [['Bois sur bois', 'Wood on wood', 'Madera sobre madera']],
      ['bbs', 'μs', ['Statique (adhérence)', 'Static (sticking)', 'Estático (adherencia)'], '0.5', '', ['μs_bois', 'μs_wood', 'μs_madera']],
      ['bbc', 'μc', ['De glissement', 'Sliding', 'De deslizamiento'], '0.3', '', ['μc_bois', 'μc_wood', 'μc_madera']],
      [['Acier sur acier, à sec', 'Steel on steel, dry', 'Acero sobre acero, en seco']],
      ['aas', 'μs', ['Statique (adhérence)', 'Static (sticking)', 'Estático (adherencia)'], '0.6', '', ['μs_acier', 'μs_steel', 'μs_acero']],
      ['aac', 'μc', ['De glissement', 'Sliding', 'De deslizamiento'], '0.3', '', ['μc_acier', 'μc_steel', 'μc_acero']],
      [['Acier sur acier, huilé', 'Steel on steel, oiled', 'Acero sobre acero, con aceite']],
      ['ahs', 'μs', ['Statique (adhérence)', 'Static (sticking)', 'Estático (adherencia)'], '0.05', '', ['μs_acierH', 'μs_steelO', 'μs_aceroA']],
      ['ahc', 'μc', ['De glissement', 'Sliding', 'De deslizamiento'], '0.03', '', ['μc_acierH', 'μc_steelO', 'μc_aceroA']],
      [['Téflon sur acier', 'Teflon on steel', 'Teflón sobre acero']],
      ['tas', 'μs', ['Statique (adhérence)', 'Static (sticking)', 'Estático (adherencia)'], '0.04', '', ['μs_teflon', 'μs_teflon', 'μs_teflon']],
      ['tac', 'μc', ['De glissement', 'Sliding', 'De deslizamiento'], '0.04', '', ['μc_teflon', 'μc_teflon', 'μc_teflon']],
      [['Glace sur glace', 'Ice on ice', 'Hielo sobre hielo']],
      ['ggs', 'μs', ['Statique (adhérence)', 'Static (sticking)', 'Estático (adherencia)'], '0.1', '', ['μs_glace', 'μs_ice', 'μs_hielo']],
      ['ggc', 'μc', ['De glissement', 'Sliding', 'De deslizamiento'], '0.03', '', ['μc_glace', 'μc_ice', 'μc_hielo']]] },
    ran('k', ['Ressort', 'Spring', 'Resorte'], 'k raideur stiffness rigidez blando duro muelle suspension', ['Catalogue Arbor Scientific ; onlycalculators.com (voitures, valeurs approchées)', 'Arbor Scientific catalogue; onlycalculators.com (cars, approximate values)', 'Catálogo Arbor Scientific; onlycalculators.com (autos, valores aproximados)'], [
      ['mou', 'k', ['Mou : ressort de TP', 'Soft: lab spring', 'Blando: resorte de laboratorio'], 2.5, 25, 'N/m', ['mou', 'soft', 'blando'], [[6.1, ["50 g l'allongent de plus de 8 cm", "50 g stretch it over 8 cm", "Con 50 g se estira más de 8 cm"]], [12, ["50 g l'allongent de 4 à 8 cm", "50 g stretch it 4 to 8 cm", "Con 50 g se estira de 4 a 8 cm"]], [25, ["50 g l'allongent de moins de 4 cm", "50 g stretch it under 4 cm", "Con 50 g se estira menos de 4 cm"]]]],
      ['dur', 'k', ['Dur : suspension de voiture', 'Stiff: car suspension', 'Duro: suspensión de auto'], 15000, 70000, 'N/m', ['dur', 'stiff', 'duro'], [[25000, ["Petite voiture", "Small car", "Auto pequeño"]], [35000, ["Berline", "Saloon car", "Sedán"]], [70000, ["Voiture de sport", "Sports car", "Auto deportivo"]]]]]),
    { g: 3, id: 'cst', n: ['Gaz parfait, pesanteur…', 'Ideal gas, gravity…', 'Gas ideal, gravedad…'], k: 'constantes constants R r g pi gaz parfait gas ideal gravite gravedad pression presion atmospherique atmosferica stefan boltzmann sigma kelvin', src: 'CODATA 2022, NIST', c: [
      ['R', 'R', ['Gaz parfait', 'Ideal gas', 'Gas ideal'], '8.314', 'J/(mol·K)', 'R'],
      ['ra', 'r', ['Gaz parfait, pour l\'air (R / masse molaire)', 'Ideal gas, for air (R / molar mass)', 'Gas ideal, para el aire (R / masa molar)'], '287', 'J/(kg·K)', ['r_air', 'r_air', 'r_aire']],
      ['g', 'g', ['Pesanteur', 'Gravity', 'Gravedad'], '9.81', 'm/s²', 'g'],
      ['pa', 'p', ['Pression atmosphérique', 'Atmospheric pressure', 'Presión atmosférica'], '101325', 'Pa', 'p_atm'],
      ['sb', 'σ', ['Stefan-Boltzmann (rayonnement)', 'Stefan-Boltzmann (radiation)', 'Stefan-Boltzmann (radiación)'], '5.67e-8', 'W/(m²·K⁴)', 'σ'],
      ['tz', 'T', ['0 °C en kelvins', '0 °C in kelvins', '0 °C en kelvin'], '273.15', 'K', 'T_0C']] },
  ];
  const GR = [['Solides', 'Solids', 'Sólidos'], ['Fluides', 'Fluids', 'Fluidos'], ['Ordres de grandeur', 'Typical ranges', 'Órdenes de magnitud'], ['Constantes', 'Constants', 'Constantes']];
  const by = (id) => IT.find((i) => i.id === id);

  /* limits and changes of state, fixed values: symbol, text, unit, beginning of the name */
  const K = {
    fus: ['T', ['Température de fusion', 'Melting temperature', 'Temperatura de fusión'], '°C', ['T_fus', 'T_melt', 'T_fus']], gel: ['T', ['Température de congélation', 'Freezing temperature', 'Temperatura de congelación'], '°C', ['T_gel', 'T_freeze', 'T_cong']],
    ebu: ['T', ['Température d\'ébullition, à 1 atm', 'Boiling temperature, at 1 atm', 'Temperatura de ebullición, a 1 atm'], '°C', ['T_eb', 'T_boil', 'T_eb']], mou: ['T', ['Se ramollit', 'Softens', 'Se ablanda'], '°C', ['T_max', 'T_max', 'T_max']],
    use: ['T', ['Température maximale d\'utilisation', 'Highest service temperature', 'Temperatura máxima de uso'], '°C', ['T_max', 'T_max', 'T_max']], car: ['T', ['Se carbonise', 'Chars', 'Se carboniza'], '°C', ['T_max', 'T_max', 'T_max']],
    deg: ['T', ['Commence à se dégrader', 'Starts to degrade', 'Empieza a degradarse'], '°C', ['T_max', 'T_max', 'T_max']], ini: ['T', ['Commence à fondre', 'Starts to melt', 'Empieza a fundirse'], '°C', ['T_fus', 'T_melt', 'T_fus']],
    Lf: ['L', ['Chaleur latente de fusion', 'Latent heat of melting', 'Calor latente de fusión'], 'kJ/kg', ['L_fus', 'L_melt', 'L_fus']], Lv: ['L', ['Chaleur latente de vaporisation', 'Latent heat of vaporization', 'Calor latente de vaporización'], 'kJ/kg', ['L_vap', 'L_vap', 'L_vap']],
  };
  const LM = {
    alu: [{ fus: 660 }, CEN], cu: [{ fus: 1085 }, CEN], acier: [{ ini: 1425 }, 'Engineering ToolBox'], inox: [{ fus: 1400 }, CEN], laiton: [{ fus: 915 }, CEN],
    beton: [{ deg: 200 }, 'PubMed Central, PMC10305228'], verre: [{ mou: 720 }, 'Hampton Research, Glass 0100'], platre: [{ use: 49 }, 'British Gypsum, Gyproc WallBoard'], bois: [{ deg: 250 }, 'JRC, Frangi (Eurocode 5)'],
    pse: [{ use: 75 }, 'Korolite EPS 160; SpecialChem'], laine: [{ use: 232 }, 'Knauf, Earthwool Performance+'], glace: [{ fus: 0, Lf: 334 }, CEN],
    eau: [{ gel: 0, ebu: 100, Lf: 334, Lv: 2257 }, CEN], gly: [{ gel: 0 }, CPR], mer: [{ gel: -1.9 }, 'TEOS-10'],
  };
  const FREEZE = { 20: -8, 30: -15, 40: -24, 50: -36 };
  const limits = (it) => (LM[it.id] ? Object.keys(LM[it.id][0]) : []), limVal = (it, k) => (it.id === 'gly' ? FREEZE[st.f.gly.c] : LM[it.id][0][k]);
  let st, box = null;
  const reset = () => { st = { q: '', cur: 'eau', view: 'list', sel: [], f: { eau: { m: 'one', a: 20, b: 80 }, mer: { m: 'one', a: 20, b: 30 }, gly: { m: 'one', a: 20, b: 60, c: 30 }, air: { m: 'one', a: 20, b: 60 } }, r: {} }; };
  reset();

  /* ---- values ---- */
  const tab = (it) => D[it.id === 'gly' ? 'g' + st.f.gly.c : it.id];
  const lim = (it) => { const d = tab(it); return [d.lo, d.lo + d.st * (d.rho.length - 1)]; };
  const at = (it, p, T) => { const d = tab(it), y = d[p], x = Math.max(0, Math.min(y.length - 1, (T - d.lo) / d.st)), i = Math.min(y.length - 2, Math.floor(x)); return y[i] + (y[i + 1] - y[i]) * (x - i); };
  const mean = (it, p, a, b) => { if (Math.abs(b - a) < 1e-9) return at(it, p, a); const N = 600; let s = 0; for (let i = 0; i < N; i++) s += at(it, p, a + (b - a) * (i + 0.5) / N); return s / N; };
  const num = (v, p) => { const n = p === 'rho' || p === 'cp' ? 4 : 3; const s = String(+v.toPrecision(n)); return s; };
  const two = (v) => { const x = +v.toPrecision(2); return x < 1e-3 ? x.toExponential() : String(x); };
  const show = (s) => { const m = /^(-?[\d.]+)e-(\d+)$/.exec(s); if (m) return m[1] + '·10⁻' + [...m[2]].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join(''); return s.replace(/^(\d{2,3})(\d{3})$/, '$1 $2'); };
  // the zones of a range: [from, to, text]
  const zones = (r) => r[7].map((z, i) => [i ? r[7][i - 1][0] : r[3], z[0], tr(z[1])]);
  const zoneOf = (r, v) => { const Z = zones(r), i = Z.findIndex((z) => v < z[1] * (1 - 1e-9)); return i < 0 ? Z.length - 1 : i; };
  const isLog = (r) => r[4] / r[3] > 6, posOf = (r, v) => (isLog(r) ? Math.log(v / r[3]) / Math.log(r[4] / r[3]) : (v - r[3]) / (r[4] - r[3]));
  const span = (z) => show(two(z[0])) + ' – ' + show(two(z[1]));
  const fval = (it, p) => { const f = st.f[it.id]; return f.m === 'one' ? at(it, p, f.a) : mean(it, p, Math.min(f.a, f.b), Math.max(f.a, f.b)); };
  const when = (it) => { const f = st.f[it.id]; return f.m === 'one' || f.a === f.b ? f.a + ' °C' : t('cmean', Math.min(f.a, f.b), Math.max(f.a, f.b)); };
  /** A line: { name, val, unit, com }, or null while nothing is chosen */
  function lineOf(key) {
    const [id, p] = key.split(':'), it = by(id), low = (s) => (/^(\p{Lu}\p{Ll}|À )/u.test(s) && !/^(Stefan|Téflon|Teflon|Teflón)/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
    if (K[p] && it.g < 2) return { name: tr(K[p][3]) + '_' + tr(it.sx), val: String(limVal(it, p)), unit: K[p][2], com: low(tr(it.n)) + (id === 'gly' ? ' ' + st.f.gly.c + ' %' : '') + ', ' + low(tr(K[p][1])) };
    if (it.g === 0) return { name: PR[p][0] + '_' + tr(it.sx), val: String(it.v[p]), unit: PR[p][2], com: low(tr(it.n)) + ', ' + it.T + ' °C' };
    if (it.g === 1) return { name: PR[p][0] + '_' + tr(it.sx), val: num(fval(it, p), p), unit: PR[p][2], com: low(tr(it.n)) + (id === 'gly' ? ' ' + st.f.gly.c + ' %' : '') + ', ' + when(it) };
    if (it.rows) { const r = it.rows.find((x) => x[0] === p), v = st.r[key]; return v == null ? null : { name: r[1] + (tr(r[6]) ? '_' + tr(r[6]) : ''), val: two(v), unit: r[5], com: low(tr(it.n)) + (it.rows.length > 1 ? ', ' + low(tr(r[2]).split(':')[0].trim()) : '') + ': ' + low(zones(r)[zoneOf(r, v)][2]) }; }
    const j = it.c.findIndex((x) => x[0] === p), c = it.c[j], hd = it.c.slice(0, j).reverse().find((x) => x.length === 1);
    return { name: tr(c[5]), val: c[3], unit: c[4], com: it.g === 3 ? low(tr(c[2])) : low(tr(it.n)) + ': ' + (hd ? low(tr(hd[0])) + ', ' : '') + low(tr(c[2])) };
  }
  const defs = () => BQ.app.run.pm.defs;
  /** The name offered: the plain one, or with a number when it is taken */
  function nameOf(s) {
    if (s.name != null) return s.name;
    const base = lineOf(s.key).name, used = new Set(defs().keys());
    if (s.rep || !used.has(base)) return base;
    for (let i = 2; ; i++) if (!used.has(base + (/\d$/.test(base) ? '_' : '') + i)) return base + (/\d$/.test(base) ? '_' : '') + i;
  }
  const badName = (n) => !BQ.expr.RE_NAME.test(n) || BQ.params.RESERVED[n] || BQ.expr.FN[n] || BQ.expr.wordOf(n);
  function note(s) {
    const n = nameOf(s), base = lineOf(s.key).name;
    if (badName(n)) return { bad: 1, h: esc(t('bad')) };
    if (st.sel.some((o) => o !== s && nameOf(o) === n)) return { bad: 1, h: esc(t('twice')) };
    if (defs().has(n)) return s.rep ? { h: esc(t('will', n)) + ` <button data-dk="${s.key}">${esc(t('keep'))}</button>` } : { bad: 1, h: esc(t('exists', n)) + ` <button data-dr="${s.key}">${esc(t('rep'))}</button>` };
    if (s.name == null && n !== base) return { h: esc(t('exists', base)) + ` <button data-dr="${s.key}">${esc(t('rep'))}</button>` };
    return null;
  }

  /* ---- drawing ---- */
  const nz = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const ticks = (a, b, n) => { const r = (b - a) / n, p = 10 ** Math.floor(Math.log10(r)), m = r / p, s = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p, o = []; for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + 1e-9 * s; v += s) o.push(+v.toPrecision(8)); return o; };
  const spark = (it, p) => { const y = tab(it)[p], m = Math.max(...y); return `<svg class="dsp" viewBox="0 0 54 20" aria-hidden="true"><path d="${y.map((v, i) => (i ? 'L' : 'M') + (1 + 52 * i / (y.length - 1)).toFixed(1) + ' ' + (19 - 17 * v / m).toFixed(1)).join('')}"/></svg>`; };
  let geo = null;
  // a curve for each ticked property, under its row; the temperatures are the same for all
  function plot() { if (box) box.querySelectorAll('.dplot').forEach(plot1); }
  function plot1(el) {
    const it = by(st.cur), f = st.f[it.id], p = el.dataset.pl, [lo, hi] = lim(it), y = tab(it)[p], W = Math.max(260, el.clientWidth), H = window.innerWidth < 640 ? 158 : 172;
    const l = 48, r = 14, tp = 24, bt = 34, z = Math.max(...y) * 1.1, PX = (T) => l + (T - lo) / (hi - lo) * (W - l - r), PY = (v) => H - bt - v / z * (H - tp - bt);
    geo = { lo, hi, l, r, W };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(tr(PR[p][1]))}"><rect class="mbg" x="${l}" y="${tp}" width="${W - l - r}" height="${H - tp - bt}"/>`;
    for (const v of ticks(0, z, 4)) s += `<path class="mgd" d="M${l} ${PY(v).toFixed(1)}H${W - r}"/><text class="mtx" x="${l - 6}" y="${(PY(v) + 3.5).toFixed(1)}" text-anchor="end">${v}</text>`;
    for (const v of ticks(lo, hi, W < 420 ? 5 : 8)) s += `<text class="mtx" x="${PX(v).toFixed(1)}" y="${H - bt + 15}" text-anchor="middle">${v}</text>`;
    s += `<text class="mlb" x="4" y="14">${PR[p][0]} [${PR[p][2]}]</text><text class="mlb" x="${W - r}" y="${H - 4}" text-anchor="end">T [°C]</text>`;
    const a = Math.min(f.a, f.b), b = Math.max(f.a, f.b), v = fval(it, p), path = (A, B) => { const n = 80; let q = ''; for (let i = 0; i <= n; i++) { const T = A + (B - A) * i / n; q += (i ? 'L' : 'M') + PX(T).toFixed(1) + ' ' + PY(at(it, p, T)).toFixed(1); } return q; };
    if (f.m === 'avg') s += `<path class="dfill" d="${path(a, b)}L${PX(b)} ${PY(0)}L${PX(a)} ${PY(0)}Z"/>`;
    else s += `<path class="dguide" d="M${PX(f.a)} ${PY(0)}V${PY(v)}H${l}"/>`;
    s += `<path class="mln" d="${path(lo, hi)}"/>`;
    if (f.m === 'avg') s += `<path class="dmean" d="M${PX(a)} ${PY(v)}H${PX(b)}"/>`;
    for (const T of f.m === 'avg' ? [f.a, f.b] : [f.a]) s += `<circle class="dpt" cx="${PX(T)}" cy="${PY(at(it, p, T))}" r="8"/>`;
    const lab = (f.m === 'avg' ? t('mean') + ' ' : '') + show(num(v, p)), tx = f.m === 'avg' ? (PX(a) + PX(b)) / 2 : PX(f.a), half = lab.length * 3.9 + 4, cx = Math.max(l + half, Math.min(W - r - half, tx));
    // the label goes above the curve, never over the line
    const top = f.m === 'avg' ? Math.min(...[0, 0.25, 0.5, 0.75, 1].map((q) => PY(at(it, p, lo + (cx - half + 2 * half * q - l) / (W - l - r) * (hi - lo))))) : PY(v), yy = top - 14 > tp + 8 ? top - 13 : Math.max(top, PY(v)) + 24;
    s += `<text class="dlab" x="${cx}" y="${yy}" text-anchor="middle">${esc(lab)}</text></svg>`;
    el.innerHTML = s;
  }
  function list() {
    const q = nz(st.q.trim()), one = q.length === 1;
    // a single letter looks for symbols (R, h, k): otherwise half the list comes out
    const hit = (i) => !q || (one ? (i.g < 2 && (i.g ? ['lam', 'rho', 'cp', 'dif', 'mu'] : ['lam', 'rho', 'cp', 'dif']).some((p) => PR[p][0] === q)) || (i.rows && i.rows.some((r) => nz(r[1])[0] === q)) || (i.c && i.c.some((c) => c[1] && nz(c[1])[0] === q)) : nz(i.n.join(' ') + ' ' + i.k + (i.g < 2 ? ' ' + PR.dif[1].join(' ') : '') + ' ' + (i.g < 2 ? limits(i).map((k) => K[k][1].join(' ')).join(' ') : '') + ' ' + (i.rows ? i.rows.map((r) => r[2].join(' ')).join(' ') : '') + (i.c ? i.c.map((c) => (c[2] || c[0]).join(' ')).join(' ') : '') + ' ' + (i.rows ? i.rows.map((r) => r[7].map((z) => z[1].join(' ')).join(' ')).join(' ') : '')).includes(q));
    let h = '', g = -1;
    for (const i of IT) { if (!hit(i)) continue; if (i.g !== g) { g = i.g; h += `<h4>${esc(tr(GR[g]))}</h4>`; }
      const n = st.sel.filter((s) => s.key.startsWith(i.id + ':')).length; h += `<button data-di="${i.id}" class="${i.id === st.cur ? 'on' : ''}"><span>${esc(tr(i.n))}</span>${n ? `<b>${n}</b>` : ''}</button>`; }
    box.querySelector('.dlist').innerHTML = h || `<p class="muted">${esc(t('none'))}</p>`;
  }
  const has = (k) => st.sel.some((s) => s.key === k);
  function card() {
    const it = by(st.cur), el = box.querySelector('.dc'); let h = `<div class="dch"><button class="btn sm dback" data-dback="1"><svg class="lico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M19 12H5.500M11.500 5.500L5 12l6.500 6.500"/></svg>${esc(t('back'))}</button><h3>${esc(tr(it.g === 3 ? GR[3] : it.n))}</h3>${it.g === 0 ? `<span class="muted">${it.T} °C</span>` : ''}</div>`;
    if (it.g === 1) {
      const f = st.f[it.id], [lo, hi] = lim(it), T = (k) => `<input class="fld" type="number" inputmode="numeric" id="dT${k}" data-dt="${k}" min="${lo}" max="${hi}" step="1" value="${f[k]}" aria-label="T ${k === 'a' ? 1 : 2}">`;
      if (it.id === 'gly') h += `<div class="drow"><span>${esc(t('pct'))}</span><div class="seg sm">${[20, 30, 40, 50].map((c) => `<button data-dg="${c}" class="${f.c === c ? 'on' : ''}">${c}</button>`).join('')}</div></div>`;
      h += `<div class="drow"><div class="seg sm"><button data-dm="one" class="${f.m === 'one' ? 'on' : ''}">${esc(t('one'))}</button><button data-dm="avg" class="${f.m === 'avg' ? 'on' : ''}">${esc(t('avg'))}</button></div><span class="dts">${f.m === 'one' ? T('a') : `${esc(t('from'))} ${T('a')} ${esc(t('to'))} ${T('b')}`} °C</span></div><p class="muted small dhint">${esc(t(f.m === 'one' ? 'drag1' : 'drag2'))}</p>`;
    }
    if (it.g < 2) for (const p of it.g ? ['lam', 'rho', 'cp', 'dif', 'mu'] : ['lam', 'rho', 'cp', 'dif']) { const on = has(it.id + ':' + p); h += `<div class="dp${it.g && on ? ' on' : ''}"><input type="checkbox" data-dc="${it.id}:${p}" id="dc-${p}" ${on ? 'checked' : ''} aria-label="${esc(tr(PR[p][1]))}"><label for="dc-${p}"><i>${PR[p][0]}</i><span class="nm">${esc(tr(PR[p][1]))}</span>${it.g && !on ? spark(it, p) : ''}<span class="vv"><b data-dv="${p}">${show(it.g ? num(fval(it, p), p) : String(it.v[p]))}</b> ${PR[p][2]}</span></label></div>${it.g && on ? `<div class="dplot" data-pl="${p}"></div>` : ''}`; }
    if (it.rows) for (const r of it.rows) {
      const k = it.id + ':' + r[0], v = st.r[k], u = r[5], cur = v == null ? -1 : zoneOf(r, v);
      h += `<div class="dr${v == null ? ' un' : ''}" data-row="${k}"><div class="drh"><i>${r[1]}</i><span class="nm">${esc(tr(r[2]))}</span><span class="vv"><b>${v == null ? esc(t('pick')) : show(two(v))}</b> ${v == null ? '' : u}</span></div>
        <input type="range" min="0" max="1" step="0.005" value="${v == null ? 0.5 : posOf(r, v)}" data-ds="${k}" aria-label="${esc(tr(r[2]))}">
        <div class="dseg" aria-hidden="true">${zones(r).map((z, i) => `<span style="width:${(100 * (posOf(r, z[1]) - posOf(r, z[0]))).toFixed(2)}%" class="${i === cur ? 'on' : ''}"></span>`).join('')}</div>
        <div class="dzs">${zones(r).map((z, i) => `<button data-dz="${k}:${i}" class="${i === cur ? 'on' : ''}"><span>${esc(z[2])}</span><em>${span(z)}${i ? '' : ' ' + u}</em></button>`).join('')}</div></div>`;
    }
    if (it.c) for (const c of it.c) h += c.length === 1 ? `<h4 class="dlim">${esc(tr(c[0]))}</h4>` : `<div class="dp"><input type="checkbox" data-dc="${it.id}:${c[0]}" id="dc-${c[0]}" ${has(it.id + ':' + c[0]) ? 'checked' : ''}><label for="dc-${c[0]}"><i>${c[1]}</i><span class="nm">${esc(tr(c[2]))}</span><span class="vv"><b>${show(c[3])}</b> ${c[4]}</span></label></div>`;
    if (it.g < 2 && LM[it.id]) h += `<h4 class="dlim">${esc(t(LM[it.id][0].Lf ? 'limc' : 'lim'))}</h4>` + limits(it).map((k) => `<div class="dp"><input type="checkbox" data-dc="${it.id}:${k}" id="dc-${k}" ${has(it.id + ':' + k) ? 'checked' : ''}><label for="dc-${k}"><i>${K[k][0]}</i><span class="nm">${esc(tr(K[k][1]))}</span><span class="vv"><b>${show(String(limVal(it, k)).replace('-', '−'))}</b> ${K[k][2]}</span></label></div>`).join('');
    const ls = LM[it.id] && LM[it.id][1] !== it.src ? ' · ' + t('lim') + (li() ? '' : ' ') + ': ' + LM[it.id][1] : '';
    h += `<p class="muted small dsrc">${esc(t('src'))}${li() ? '' : ' '}: ${esc(tr(it.src) + ls)}</p>`;
    el.innerHTML = h; plot();
  }
  function tray() {
    box.querySelector('.dlines').innerHTML = st.sel.length ? st.sel.map((s) => { const L = lineOf(s.key), n = nameOf(s), q = note(s); return `<div class="dln"><div class="dl1"><input class="mono" id="dn-${s.key.replace(':', '-')}" data-dn="${s.key}" value="${esc(n)}" size="${Math.max(4, n.length)}" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${esc(t('name'))}"><code><span class="t-op">=</span> <span class="t-num">${L.val}</span>${L.unit ? ` <span class="t-unit">[${esc(L.unit)}]</span>` : ''} <span class="t-com">% ${esc(L.com)}</span></code><button class="dx" data-dx="${s.key}" aria-label="${esc(t('del'))}">${BQ.X}</button></div><div class="dnote${q && q.bad ? ' bad' : ''}">${q ? q.h : ''}</div></div>`; }).join('') : `<p class="muted small">${esc(t('empty'))}</p>`;
    go();
  }
  function go() { const b = box.querySelector('[data-dgo]'), n = st.sel.length; b.disabled = !n || st.sel.some((s) => { const q = note(s); return q && q.bad; }); b.textContent = t('go') + (n ? ' (' + n + ')' : ''); box.querySelector('[data-dclear]').hidden = !n; }
  const vals = () => { const it = by(st.cur); if (it.g === 1) box.querySelectorAll('[data-dv]').forEach((e) => { e.textContent = show(num(fval(it, e.dataset.dv), e.dataset.dv)); }); plot(); tray(); };
  function open() {
    BQ.app.modal(`<div class="mhead"><h2>${esc(t('title'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="${esc(t('close'))}">${BQ.X}</button></div>
      <div class="dw" data-view="${st.view}"><div class="dside"><input type="search" class="fld" id="dq" placeholder="${esc(t('find'))}" value="${esc(st.q)}" autocomplete="off" spellcheck="false"><div class="dlist"></div></div><div class="dc"></div></div>
      <div class="dt"><div class="dth"><b>${esc(t('ins'))}</b><button class="btn sm" data-dclear="1">${esc(t('clear'))}</button><button class="btn pri" data-dgo="1"></button></div><div class="dlines"></div></div>`, 'datos');
    box = document.getElementById('mbox'); list(); card(); tray();
  }
  function insert() {
    const app = BQ.app, n = st.sel.length;
    app.S.tab = 'params'; if (!app.S.lay.panel) app.action('panel'); if (app.S.sheet === 'min') app.S.sheet = 'half';
    app.edit(t('act'), (m) => {
      const ls = m.params.replace(/\s+$/, '').split('\n'), add = [];
      for (const s of st.sel) { const L = lineOf(s.key), nm = nameOf(s), line = `${nm} = ${L.val}${L.unit ? ' [' + L.unit + ']' : ''}  % ${L.com}`, old = defs().get(nm); if (old) ls[old.i] = old.cs > 0 ? line.slice(0, line.indexOf('%')).trimEnd().padEnd(old.cs - 2) + '  ' + line.slice(line.indexOf('%')) : line; else add.push(line); }
      m.params = ls.concat(add).join('\n');
    }, null, { hard: true });
    st.sel = []; st.r = {}; app.closeModal(); app.toast(t('done', n));
    const pb = document.querySelector('.pbody'); if (pb) { pb.scrollTop = 0; const ta = pb.querySelector('[data-edta=params]'); if (ta) ta.scrollTop = ta.scrollHeight; }
  }
  const toggle = (k, on) => { st.sel = st.sel.filter((s) => s.key !== k); if (on) { st.sel.push({ key: k }); setTimeout(() => { const l = box && box.querySelector('.dlines'); if (l) l.scrollTop = l.scrollHeight; }); } };

  if (typeof document !== 'undefined') listen();
  function listen() {
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-datos]')) { st.view = 'list'; open(); return; }
      if (!box || !e.target.closest('.modal.datos')) return;
      const q = (a) => { const el = e.target.closest('[data-' + a + ']'); return el && el.getAttribute('data-' + a); }, f = st.f[st.cur]; let v;
      if ((v = q('di'))) { st.cur = v; st.view = 'card'; box.querySelector('.dw').dataset.view = 'card'; list(); card(); box.querySelector('.dc').scrollTop = 0; }
      else if (q('dback')) { st.view = 'list'; box.querySelector('.dw').dataset.view = 'list'; }
      else if ((v = q('dm'))) { f.m = v; card(); tray(); }
      else if ((v = q('dg'))) { f.c = +v; const [lo, hi] = lim(by('gly')); f.a = Math.max(lo, Math.min(hi, f.a)); f.b = Math.max(lo, Math.min(hi, f.b)); card(); tray(); }
      else if ((v = q('dx'))) { toggle(v, false); delete st.r[v]; list(); card(); tray(); }
      else if ((v = q('dr'))) { const s = st.sel.find((o) => o.key === v); if (s.name == null) s.name = lineOf(v).name; s.rep = true; tray(); }
      else if ((v = q('dk'))) { const s = st.sel.find((o) => o.key === v); s.rep = false; s.name = null; tray(); }
      else if ((v = q('dz'))) pickZone(v);
      else if (q('dclear')) { st.sel = []; st.r = {}; list(); card(); tray(); }
      else if (q('dgo')) insert();
    });
    document.addEventListener('input', (e) => {
      const d = e.target.dataset; if (!box || !e.target.closest('.modal.datos')) return;
      if (e.target.id === 'dq') { st.q = e.target.value; list(); }
      else if (d.dc) { toggle(d.dc, e.target.checked); const it = by(st.cur); if (it.g === 1 && !K[d.dc.split(':')[1]]) { const id = e.target.id, on = e.target.checked; card(); document.getElementById(id).focus({ preventScroll: true }); if (on) box.querySelector(`[data-pl=${id.slice(3)}]`).scrollIntoView({ block: 'nearest' }); } list(); tray(); }
      else if (d.dt) { const [lo, hi] = lim(by(st.cur)), v = parseFloat(e.target.value); if (v >= lo && v <= hi) { st.f[st.cur][d.dt] = v; vals(); } }
      else if (d.ds) slide(e.target);
      else if (d.dn) { const s = st.sel.find((o) => o.key === d.dn); s.name = e.target.value.trim().replace(/µ/g, 'μ'); s.rep = false; e.target.size = Math.max(4, s.name.length); st.sel.forEach((o, i) => { const n = note(o), el = box.querySelectorAll('.dnote')[i]; el.className = 'dnote' + (n && n.bad ? ' bad' : ''); el.innerHTML = n ? n.h : ''; if (n && o === s) el.scrollIntoView({ block: 'nearest' }); }); go(); }
    });
    document.addEventListener('change', (e) => { if (e.target.dataset.dt && box) e.target.value = st.f[st.cur][e.target.dataset.dt]; });
    const rowOf = (k) => by(k.split(':')[0]).rows.find((x) => x[0] === k.split(':')[1]);
    function setR(k, v) {
      const r = rowOf(k), row = box.querySelector(`[data-row="${k}"]`), cur = zoneOf(r, v); st.r[k] = v;
      row.classList.remove('un'); row.querySelector('.vv').innerHTML = `<b>${show(two(v))}</b> ${r[5]}`;
      for (const q of ['.dseg span', '.dzs button']) row.querySelectorAll(q).forEach((e, i) => e.classList.toggle('on', i === cur));
      if (!has(k)) { toggle(k, true); list(); } tray();
    }
    function slide(el) { const k = el.dataset.ds, r = rowOf(k), x = +el.value; setR(k, Math.max(r[3], Math.min(r[4], +two(isLog(r) ? r[3] * (r[4] / r[3]) ** x : r[3] + (r[4] - r[3]) * x)))); }
    // a zone touched: its typical value, or the middle of the zone
    function pickZone(d) { const i = d.lastIndexOf(':'), k = d.slice(0, i), r = rowOf(k), z = zones(r)[+d.slice(i + 1)], v = r[7][+d.slice(i + 1)][2] || +two(isLog(r) ? Math.sqrt(z[0] * z[1]) : (z[0] + z[1]) / 2); setR(k, v); box.querySelector(`[data-ds="${k}"]`).value = posOf(r, v); }
    // a tap on the thumb of a slider chooses too, without moving it
    document.addEventListener('pointerup', (e) => { if (e.target.dataset && e.target.dataset.ds) slide(e.target); });
    // the points of the curve are dragged
    let drag = null, dragP = null, p0 = null;
    const toT = (e) => { const r = box.querySelector(`[data-pl=${dragP}] svg`).getBoundingClientRect(), x = (e.clientX - r.left) * geo.W / r.width; return Math.round(Math.max(geo.lo, Math.min(geo.hi, geo.lo + (x - geo.l) / (geo.W - geo.l - geo.r) * (geo.hi - geo.lo)))); };
    const setT = (e) => { const f = st.f[st.cur]; f[drag] = toT(e); const i = document.getElementById('dT' + drag); if (i) i.value = f[drag]; vals(); };
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest || !e.target.closest('.dplot')) return; dragP = e.target.closest('.dplot').dataset.pl; const f = st.f[st.cur], T = toT(e); drag = f.m === 'avg' && Math.abs(T - f.b) < Math.abs(T - f.a) ? 'b' : 'a'; const pl = e.target.closest('.dplot'); try { pl.setPointerCapture(e.pointerId); } catch (x) { /* */ } if (e.pointerType === 'mouse') { e.preventDefault(); p0 = null; setT(e); } else p0 = [e.clientX, e.clientY]; });   // (with a finger: a vertical move scrolls the card, a horizontal one moves the point)
    document.addEventListener('pointermove', (e) => { if (!drag) return; if (p0) { const dx = Math.abs(e.clientX - p0[0]); if (dx < 7 || dx < Math.abs(e.clientY - p0[1])) return; p0 = null; } setT(e); });
    document.addEventListener('pointerup', (e) => { if (drag) setT(e); drag = null; }); document.addEventListener('pointercancel', () => { drag = null; });
    window.addEventListener('resize', () => { if (box && box.querySelector('.dplot')) plot(); });
  }

  BQ.physdata = { IT, D, K, open, title: () => t('title'), lineOf, limits, state: () => st, setRange: (k, v) => { st.r[k] = v; }, button: () => `<button class="tbtn dbtn" data-datos="1"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 5.500a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2ZM4 20.500a2 2 0 0 0 2 2h13M8.500 8h6.500M8.500 12h4.500"/></svg>${esc(t('btn'))}</button>` };
})();
