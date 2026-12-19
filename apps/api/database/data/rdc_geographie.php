<?php

/*
 * Référentiel géographique de la RDC : 26 provinces, 33 villes (entités administratives)
 * et 7 cités en cours de transformation en villes, avec leurs communes.
 *
 * Sources : Constitution (art. 2) pour les provinces ; lois électorales (annexes CENI)
 * et Wikipédia « Cities / Communes of the Democratic Republic of the Congo » pour les villes,
 * leurs communes et les coordonnées des centres-villes.
 * Kinshasa : communes regroupées par district (Funa, Lukunga, Mont-Amba, Tshangu).
 *
 * Format : province => [ville => [kind, capitale?, lat, lng, communes]]
 * Les communes de Kinshasa sont indexées par district.
 */

return [
    'Kinshasa' => [
        'Kinshasa' => ['ville', true, -4.3233, 15.3081, [
            'Funa' => ['Bandalungwa', 'Bumbu', 'Kalamu', 'Kasa-Vubu', 'Makala', 'Ngiri-Ngiri', 'Selembao'],
            'Lukunga' => ['Barumbu', 'Gombe', 'Kinshasa', 'Kintambo', 'Lingwala', 'Mont-Ngafula', 'Ngaliema'],
            'Mont-Amba' => ['Kisenso', 'Lemba', 'Limete', 'Matete', 'Ngaba'],
            'Tshangu' => ['Kimbanseke', 'Maluku', 'Masina', "N'Djili", "N'Sele"],
        ]],
    ],
    'Bas-Uele' => [
        'Buta' => ['ville', true, 2.82, 24.74, ['Babade', 'Dobea', 'Finant', 'Tepatondele']],
    ],
    'Équateur' => [
        'Mbandaka' => ['ville', true, 0.0486, 18.2603, ['Mbandaka', 'Wangata']],
    ],
    'Haut-Katanga' => [
        'Lubumbashi' => ['ville', true, -11.6697, 27.4581, ['Annexe', 'Kamalondo', 'Kampemba', 'Katuba', 'Kenya', 'Lubumbashi', 'Ruashi']],
        'Likasi' => ['ville', false, -10.9833, 26.7333, ['Kikula', 'Likasi', 'Panda', 'Shituru']],
        'Kasumbalesa' => ['cite', false, -12.2564, 27.8028, []],
    ],
    'Haut-Lomami' => [
        'Kamina' => ['ville', true, -8.7351, 24.998, ['Dimayi', 'Kamina', 'Sobongo']],
    ],
    'Haut-Uele' => [
        'Isiro' => ['ville', true, 2.7833, 27.6167, ['Kupa', 'Mambaya', 'Mendambo']],
    ],
    'Ituri' => [
        'Bunia' => ['ville', true, 1.5604, 30.24, ['Mbunya', 'Nyakasanza', 'Shari']],
    ],
    'Kasaï' => [
        'Tshikapa' => ['ville', true, -6.4167, 20.8, ['Dibumba I', 'Dibumba II', 'Kanzala', 'Mabondo', 'Mbumba']],
    ],
    'Kasaï-Central' => [
        'Kananga' => ['ville', true, -5.897, 22.4488, ['Kananga', 'Katoka', 'Lukonga', 'Ndesha', 'Nganza']],
        'Tshimbulu' => ['cite', false, -6.48, 22.85, []],
    ],
    'Kasaï-Oriental' => [
        'Mbuji-Mayi' => ['ville', true, -6.1209, 23.5967, ['Bipemba', 'Dibindi', 'Diulu', 'Kanshi', 'Muya']],
    ],
    'Kongo-Central' => [
        'Matadi' => ['ville', true, -5.8167, 13.4833, ['Matadi', 'Mvuzi', 'Nzanza']],
        'Boma' => ['ville', false, -5.85, 13.05, ['Kabondo', 'Kalamu', 'Nzadi']],
    ],
    'Kwango' => [
        'Kenge' => ['ville', true, -4.8056, 17.0417, ['Cinq Mai', 'Laurent-Désiré Kabila', 'Manonga', 'Masikita', 'Mavula']],
    ],
    'Kwilu' => [
        'Bandundu' => ['ville', true, -3.31, 17.38, ['Basoko', 'Disasi', 'Mayoyo']],
        'Kikwit' => ['ville', false, -5.0333, 18.8167, ['Kazamba', 'Lukemi', 'Lukolela', 'Nzinda']],
    ],
    'Lomami' => [
        'Kabinda' => ['ville', true, -6.1296, 24.48, ['Kabondo', 'Kabuelabuela', 'Kajiba', 'Mudingayi']],
        'Mwene-Ditu' => ['ville', false, -7.0, 23.45, ['Bondoyi', 'Musadi', 'Mwene-Ditu']],
    ],
    'Lualaba' => [
        'Kolwezi' => ['ville', true, -10.7167, 25.4667, ['Dilala', 'Manika']],
        'Kasaji' => ['cite', false, -10.3667, 23.45, []],
    ],
    'Mai-Ndombe' => [
        'Inongo' => ['ville', true, -1.94, 18.28, ['Bonse', 'Mpolo', 'Mpongonzoli']],
    ],
    'Maniema' => [
        'Kindu' => ['ville', true, -2.95, 25.9167, ['Alunguli', 'Kasuku', 'Mikelenge']],
    ],
    'Mongala' => [
        'Lisala' => ['ville', true, 2.14, 21.51, ['Bolikango', 'Mongala']],
    ],
    'Nord-Kivu' => [
        'Goma' => ['ville', true, -1.6794, 29.2336, ['Goma', 'Karisimbi']],
        'Beni' => ['ville', false, 0.5, 29.4667, ['Beu', 'Bungulu', 'Mulekera', 'Ruwenzori']],
        'Butembo' => ['ville', false, 0.1251, 29.299, ['Bulengera', 'Kimemi', 'Mususa', 'Vulamba']],
        'Oicha' => ['cite', false, 0.6975, 29.5197, []],
    ],
    'Nord-Ubangi' => [
        'Gbadolite' => ['ville', true, 4.275, 21.0, ['Gbadolite', 'Molegbe', 'Nganza']],
    ],
    'Sankuru' => [
        'Lusambo' => ['ville', true, -4.9696, 23.43, ['Kabondo', 'Lupembe', 'Lusambo', 'Tusuanganyi']],
        'Lumumbaville' => ['ville', false, -4.0748, 24.5515, ['Ewango', 'Wembo-Nyama']],
    ],
    'Sud-Kivu' => [
        'Bukavu' => ['ville', true, -2.5, 28.8667, ['Bagira', 'Ibanda', 'Kadutu']],
        'Uvira' => ['cite', false, -3.4044, 29.1379, []],
        'Baraka' => ['cite', false, -4.1041, 29.094, []],
        'Kamituga' => ['cite', false, -3.06, 28.18, []],
    ],
    'Sud-Ubangi' => [
        'Gemena' => ['ville', true, 3.25, 19.7667, ['Gbazubu', 'Labo', 'Lac-Ntumba', 'Mont Gila']],
        'Zongo' => ['ville', false, 4.35, 18.6, ['Nzulu', 'Wango']],
    ],
    'Tanganyika' => [
        'Kalemie' => ['ville', true, -5.9147, 29.1939, ['Kalemie', 'Lac', 'Lukuga']],
    ],
    'Tshopo' => [
        'Kisangani' => ['ville', true, 0.5153, 25.1911, ['Kabondo', 'Kisangani', 'Lubunga', 'Makiso', 'Mangobo', 'Tshopo']],
    ],
    'Tshuapa' => [
        'Boende' => ['ville', true, -0.2196, 20.86, ['Boende', 'Tshuapa']],
    ],
];
