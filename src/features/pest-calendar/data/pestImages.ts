/**
 * Zararlı/hastalık fotoğrafları — Wikimedia Commons, yalnız ticari kullanıma
 * izin veren lisanslar (CC0, kamu malı, CC BY, CC BY-SA). Dosyalar uygulamaya
 * gömülüdür (public/pest-images), sunucu trafiği yoktur. Her fotoğrafta
 * fotoğrafçı ve lisans gösterilmelidir.
 *
 * OTOMATİK ÜRETİLDİ: scripts/pest-images (Claude oturumu, Aralık 2026).
 */
export type PestImage = {
  file: string;
  artist: string;
  license: string;
  page: string;
};

export const PEST_IMAGES: Record<string, PestImage> = {
  "Aceria erinea": { file: "aceria-erinea.webp", artist: "Rasbak", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Aceria_erinea_on_Juglans_regia_backside_leaf,_okkernootviltmijt_achterkant_blad_(1).JPG" },
  "Aceria sheldoni": { file: "aceria-sheldoni.webp", artist: "Giancarlo Dessì", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Aceria_sheldoni_3.jpg" },
  "Aculus schlechtendali": { file: "aculus-schlechtendali.webp", artist: "Alfred Nalepa (1856-1929)", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Phyllocoptes_Schlechtendali_-_Tafel_4_-_Die_Naturgeschichte_der_Gallmilben,_1894.jpg" },
  "Agriotes": { file: "agriotes.webp", artist: "James K. Lindsey", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Agriotes.gallicus.jpg" },
  "Agrotis": { file: "agrotis.webp", artist: "Fvlamoen", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Agrotis_puta_190507.jpg" },
  "Agrotis ipsilon": { file: "agrotis-ipsilon.webp", artist: "Yazarı bilinmiyor", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Agrotis_ipsilon_(ento-csiro-au).jpg" },
  "Anarsia lineatella": { file: "anarsia-lineatella.webp", artist: "Donald Hobern from Canberra, Australia", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Anarsia_lineatella.jpg" },
  "Anthonomus": { file: "anthonomus.webp", artist: "Agricultural Research Service, United States Department o…", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Boll_weevil.jpg" },
  "Aonidiella aurantii": { file: "aonidiella-aurantii.webp", artist: "VictorCegarra", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Aonidiella_aurantii.JPG" },
  "Aphis pomi": { file: "aphis-pomi.webp", artist: "Wikimedia Commons", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Snodgrass_Aphis_pomi.jpg" },
  "Archips rosanus": { file: "archips-rosanus.webp", artist: "Ryan Hodnett", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Rose_Tortrix_Moth_(Archips_rosana)_-_B%C3%A6rum,_Norway_2021-07-14.jpg" },
  "Asymmetrasca decedens": { file: "asymmetrasca-decedens.webp", artist: "Emanuel Kern", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Asymmetrasca_decedens_-_Emanuel_Kern_-_427586985.jpeg" },
  "Bactrocera oleae": { file: "bactrocera-oleae.webp", artist: "Alvesgaspar", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Fly_December_2007-11.jpg" },
  "Botrytis cinerea": { file: "botrytis-cinerea.webp", artist: "Rasbak", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Aardbei_Lambada_vruchtrot_Botrytis_cinerea.jpg" },
  "Calocoris": { file: "calocoris.webp", artist: "Darius Baužys", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Calocoris_affinis.jpg" },
  "Capnodis": { file: "capnodis.webp", artist: "Siga", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Capnodis_tenebricosa_up.jpg" },
  "Capnodis cariosa": { file: "capnodis-cariosa.webp", artist: "Siga", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Capnodis_cariosa_bl.JPG" },
  "Cerambyx": { file: "cerambyx.webp", artist: "Lidewijde at Dutch Wikipedia", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Heldenbok.jpg" },
  "Ceratitis capitata": { file: "ceratitis-capitata.webp", artist: "Scott Bauer, U.S. Department of Agriculture", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Male_medfly_close_up_insect.jpg" },
  "Chromaphis juglandicola": { file: "chromaphis-juglandicola.webp", artist: "Xavier Roig", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Camligniperdus3.jpg" },
  "Cimbex quadrimaculata": { file: "cimbex-quadrimaculata.webp", artist: "Hectonichus", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Cimbicidae_-_Palaeocimbex_quadrimaculatus.JPG" },
  "Cossus cossus": { file: "cossus-cossus.webp", artist: "J. Lunau", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Caterpillars_cossus_cossus.jpg" },
  "Cydia pomonella": { file: "cydia-pomonella.webp", artist: "Wikimedia Commons", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Cydia_pomonella_(Falter).jpg" },
  "Dialeurodes citri": { file: "dialeurodes-citri.webp", artist: "Kaldari", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Dialeurodes_citri_larva.jpg" },
  "Ectomyelois ceratoniae": { file: "ectomyelois-ceratoniae.webp", artist: "David Rankin", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Ectomyelois_ceratoniae_-_iNaturalist_581564228.jpg" },
  "Empoasca decipiens": { file: "empoasca-decipiens.webp", artist: "Hectonichus", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Cicadellidae_-_Empoasca_decipiens.jpg" },
  "Eriosoma lanigerum": { file: "eriosoma-lanigerum.webp", artist: "User:MarkusHagenlocher", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Apfelblutlaus_Schnittwunde.jpg" },
  "Erwinia amylovora": { file: "erwinia-amylovora.webp", artist: "Sebastian Stabinger", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Apple_tree_with_fire_blight.jpg" },
  "Euproctis chrysorrhoea": { file: "euproctis-chrysorrhoea.webp", artist: "Alvesgaspar (talk)", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Euproctis_chrysorrhoea_(Linnaeus,_1758).jpg" },
  "Eurygaster": { file: "eurygaster.webp", artist: "Didier Descouens", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Eurygaster_maura_MHNT_dos.jpg" },
  "Eurytoma amygdali": { file: "eurytoma-amygdali.webp", artist: "H. Dumas", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:E._amygdali-mating.JPG" },
  "Gnomonia leptostyla": { file: "gnomonia-leptostyla.webp", artist: "Rasbak", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Gnomonia_leptostyla_on_Juglans_regia_Buccaneer_(1).jpg" },
  "Gryllotalpa gryllotalpa": { file: "gryllotalpa-gryllotalpa.webp", artist: "Didier Descouens", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Gryllotalpa_gryllotalpa_MHNT.jpg" },
  "Gypsonoma dealbana": { file: "gypsonoma-dealbana.webp", artist: "Donald Hobern", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Gypsonoma_dealbana.jpg" },
  "Hedya nubiferana": { file: "hedya-nubiferana.webp", artist: "picture taken by Olaf Leillinger", license: "CC BY-SA 2.5", page: "https://commons.wikimedia.org/wiki/File:Hedya.nubiferana.7512.jpg" },
  "Helicoverpa armigera": { file: "helicoverpa-armigera.webp", artist: "Raimundo Pastor", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Helicoverpa_armigera_(RPS_29-06-2025)_gusano_cogollero.png" },
  "Homoeosoma nebulellum": { file: "homoeosoma-nebulellum.webp", artist: "Ilia Ustyantsev from Russia", license: "CC BY-SA 2.0", page: "https://commons.wikimedia.org/wiki/File:Homoeosoma_nebulella_-_Eurasian_sunflower_moth_-_%D0%9E%D0%B3%D0%BD%D1%91%D0%B2%D0%BA%D0%B0_%D0%BF%D0%BE%D0%B4%D1%81%D0%BE%D0%BB%D0%BD%D0%B5%D1%87%D0%BD%D0%B8%D0%BA%D0%BE%D0%B2%D0%B0%D1%8F_(40318620565).jpg" },
  "Hoplocampa": { file: "hoplocampa.webp", artist: "Nordisk familjebok", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Plommonstekel_ugglan.jpg" },
  "Hyphantria cunea": { file: "hyphantria-cunea.webp", artist: "TampAGS, for AGS Media", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Hyphantria_cunea,_adult.jpg" },
  "Leptinotarsa decemlineata": { file: "leptinotarsa-decemlineata.webp", artist: "Scott Bauer, USDA ARS", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Colorado_potato_beetle.jpg" },
  "Leveillula taurica": { file: "leveillula-taurica.webp", artist: "Dr. Parthasarathy Seethapathy, Amrita School of Agricultu…", license: "CC BY 3.0", page: "https://commons.wikimedia.org/wiki/File:5573619-PPT-powdery_mildew_(Leveillula_taurica).jpg" },
  "Malacosoma neustria": { file: "malacosoma-neustria.webp", artist: "Wikimedia Commons", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Malacosoma_neustria_adult.jpg" },
  "Megastigmus pistaciae": { file: "megastigmus-pistaciae.webp", artist: "H. Dumas", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Megastigmus_pistaciae.JPG" },
  "Monilinia laxa": { file: "monilinia-laxa.webp", artist: "Agronom", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Brunatna_zgnilizna_drzew_pestkowych.jpg" },
  "Monosteira unicostata": { file: "monosteira-unicostata.webp", artist: "Morini33", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Monosteira_unicostata.jpg" },
  "Oberea linearis": { file: "oberea-linearis.webp", artist: "Siga", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Oberea_linearis_up.JPG" },
  "Otiorhynchus": { file: "otiorhynchus.webp", artist: "Opuntia", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Otiorhynchus_sulcatus_23-8-2007_20-10-41.JPG" },
  "Palomena prasina": { file: "palomena-prasina.webp", artist: "Didier Descouens", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Palomena_prasina_MHNT_L%C3%A9guevin_Blanc.jpg" },
  "Palpita unionalis": { file: "palpita-unionalis.webp", artist: "picture taken by Olaf Leillinger", license: "CC BY-SA 2.5", page: "https://commons.wikimedia.org/wiki/File:Palpita.vitrealis.7611.jpg" },
  "Panonychus ulmi": { file: "panonychus-ulmi.webp", artist: "Desmond W. Helmore", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:ACAR_Tetranychidae_Panonychus_ulmi.png" },
  "Parlatoria oleae": { file: "parlatoria-oleae.webp", artist: "Photographs by Raymond J. Gill, © 2003 California Departm…", license: "CC BY 2.5", page: "https://commons.wikimedia.org/wiki/File:Parlatoria_oleae.jpg" },
  "Phyllactinia guttata": { file: "phyllactinia-guttata.webp", artist: "F. W. Anderson. Not sure of Anderson's exact death year,…", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Phyllactinia_guttata_1890.jpg" },
  "Phyllonorycter": { file: "phyllonorycter.webp", artist: "Mick Talbot", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Phyllonorycter_corylifoliella_2.jpg" },
  "Phytophthora infestans": { file: "phytophthora-infestans.webp", artist: "No machine-readable author provided. Fk assumed (based on…", license: "CC BY 2.5", page: "https://commons.wikimedia.org/wiki/File:Unidentified_disease_on_potato_leaf.jpg" },
  "Phytoptus avellanae": { file: "phytoptus-avellanae.webp", artist: "Rosser1954", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Phytoptus_avellanae_-_Big_Bud_gall.JPG" },
  "Plasmopara viticola": { file: "plasmopara-viticola.webp", artist: "Rude", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Mildew-back.JPG" },
  "Pseudomonas savastanoi": { file: "pseudomonas-savastanoi.webp", artist: "Wikimedia Commons", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Pseudomonas_savastanoi_g1.jpg" },
  "Sesamia nonagrioides": { file: "sesamia-nonagrioides.webp", artist: "gailhampshire from Cradley, Malvern, U.K", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Sesamia_nonagrioides._Noctuidae_.Xyleninae._Apameini._Sesamiina._(5257594156).jpg" },
  "Spodoptera exigua": { file: "spodoptera-exigua.webp", artist: "Dumi", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Spodoptera_exigua1.jpg" },
  "Stephanitis pyri": { file: "stephanitis-pyri.webp", artist: "Jacques maugars", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Tigres_du_poirier_(Photo_Jacques_Maugars).jpg" },
  "Synanthedon myopaeformis": { file: "synanthedon-myopaeformis.webp", artist: "Neil Phillips", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Red-belted_Clearwing_Synanthedon_myopaeformis.jpg" },
  "Taphrina deformans": { file: "taphrina-deformans.webp", artist: "Giancarlo Dessì", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Taphrina_deformans_1.jpg" },
  "Tetranychus urticae": { file: "tetranychus-urticae.webp", artist: "Desmond W. Helmore", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:ACAR_Tetranychidae_Tetranychus_urticae.png" },
  "Theresimima ampelophaga": { file: "theresimima-ampelophaga.webp", artist: "Mann", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Theresimima_ampelophaga.JPG" },
  "Tuta absoluta": { file: "tuta-absoluta.webp", artist: "Patrick Clement from West Midlands, England", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:35.127_BF825a_Tuta_absoluta_(6411721185).jpg" },
  "Uncinula necator": { file: "uncinula-necator.webp", artist: "Wikimedia Commons", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:UncinulaNecatorOnGrapes.jpg" },
  "Wilsonomyces carpophilus": { file: "wilsonomyces-carpophilus.webp", artist: "Tigerente", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Schrotschusskrankheit_Prunus_laurocerasus_20260704a.jpg" },
  "Xyleborus dispar": { file: "xyleborus-dispar.webp", artist: "Emil Hochdanz", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Xyleborus.dispar.-.calwer.29.26.jpg" },
  "Yponomeuta malinellus": { file: "yponomeuta-malinellus.webp", artist: "Sarefo", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Yponomeuta.malinellus.mounted.jpg" },
  "Zabrus": { file: "zabrus.webp", artist: "Emil Hochdanz", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Zabrus.spinipes.-.calwer.06.09.jpg" },
  "Zeuzera pyrina": { file: "zeuzera-pyrina.webp", artist: "Bernard DUPONT from FRANCE", license: "CC BY-SA 2.0", page: "https://commons.wikimedia.org/wiki/File:Leopard_Moth_(Zeuzera_pyrina)_(8338472652).jpg" },
  "Epicometis hirta": { file: "epicometis-hirta.webp", artist: "Jean-Jacques MILAN", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Epicometis_hirta.jpg" },
  "Puccinia": { file: "puccinia.webp", artist: "James Kolmer", license: "Kamu malı", page: "https://commons.wikimedia.org/wiki/File:Wheat_leaf_rust_on_wheat.jpg" },
  "Thaumetopoea solitaria": { file: "thaumetopoea-solitaria.webp", artist: "שומבלע", license: "CC BY-SA 2.5", page: "https://commons.wikimedia.org/wiki/File:Thaumetopoea_solitaria.JPG" },
  "Thrips tabaci": { file: "thrips-tabaci.webp", artist: "Alton N. Sparks, Jr., University of Georgia, Bugwood.org", license: "CC BY 3.0", page: "https://commons.wikimedia.org/wiki/File:Thrips_tabaci.jpg" },
};

/** Latince adın ilk türünü anahtar yapar: "Cydia pomonella, X y" → "Cydia pomonella". */
export function pestImageKey(latince: string | null | undefined): string | null {
  if (!latince) return null;
  let s = latince.split(',')[0].trim();
  s = s.replace(/\s+(spp?\.|vd\.|pv\..*)$/, '').replace(/\s*\(.*?\)/g, '').trim();
  return s || null;
}

export function pestImageFor(latince: string | null | undefined): PestImage | null {
  const key = pestImageKey(latince);
  return key ? PEST_IMAGES[key] ?? null : null;
}
