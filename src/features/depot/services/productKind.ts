// İlacın türünü etken maddeden (ya da adında yazıyorsa addan) bulur; yalnız kutu görseli ve etiket yazısı içindir.
// Emin olunamazsa ya da ürün karışımsa "ilac" döner: yanlış tür göstermektense tür gösterilmez.
export type ProductKind = 'herbisit' | 'fungisit' | 'insektisit' | 'akarisit' | 'ilac' | 'gubre';
export const KIND_LABEL: Record<ProductKind, string> = {
  herbisit: 'Ot ilacı', fungisit: 'Mantar ilacı', insektisit: 'Böcek ilacı', akarisit: 'Kırmızı örümcek ilacı', ilac: 'İlaç', gubre: 'Gübre',
};

/** Türkçe ve İngilizce yazımı aynı kalıba indirir: "Chlorpyrifos" ve "Klorpirifos" → "klorpirifos". */
export function foldChemical(v: string): string {
  return v.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i')
    .replace(/ph/g, 'f').replace(/th/g, 't').replace(/ch/g, 'k').replace(/x/g, 'ks').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
    .replace(/y/g, 'i').replace(/q/g, 'k').replace(/([a-z])\1+/g, '$1');
}

const LISTS: Record<'herbisit' | 'fungisit' | 'insektisit' | 'akarisit', string> = {
  herbisit: 'glyphosate tribenuron glufosinate diquat paraquat pendimethalin metribuzin mesotrione tembotrione clodinafop pinoxaden fluazifop quizalofop clethodim haloxyfop propaquizafop fenoxaprop diclofop cyhalofop cycloxydim oxyfluorfen metolachlor acetochlor dimethenamid dicamba fluroxypyr clopyralid aminopyralid picloram triclopyr bentazon imazamox imazethapyr terbuthylazine isoxaflutole florasulam pyroxsulam penoxsulam bispyribac aclonifen trifluralin linuron diflufenican flumioxazin mcpa propanil prosulfocarb ethofumesate phenmedipham desmedipham metamitron carfentrazone pyraflufen napropamide oxadiazon bromoxynil lenacil clomazone flurochloridone indaziflam',
  fungisit: 'mancozeb maneb zineb propineb metiram thiram ziram captan folpet metalaxyl benalaxyl fosetyl cymoxanil dimethomorph boscalid fluopyram fluopicolide fluxapyroxad bixafen pydiflumetofen penthiopyrad isopyrazam benzovindiflupyr sedaxane fludioxonil cyprodinil pyrimethanil fenhexamid fenpyrazamine chlorothalonil dodine thiophanate carbendazim propamocarb mandipropamid ametoctradin cyazofamid amisulbrom fluazinam iprodione spiroxamine fenpropidin quinoxyfen proquinazid metrafenone pyriofenone cyflufenamid dithianon bupirimate meptyldinocap zoxamide oxathiapiprolin famoxadone hymexazol trichoderma kükürt bakır copper',
  insektisit: 'acetamiprid imidacloprid thiacloprid thiamethoxam clothianidin dinotefuran chlorpyrifos malathion dimethoate phosmet spinosad spinetoram emamectin chlorantraniliprole cyantraniliprole tetraniliprole flubendiamide indoxacarb metaflumizone spirotetramat sulfoxaflor flupyradifurone flonicamid pymetrozine pyriproxyfen buprofezin novaluron lufenuron diflubenzuron teflubenzuron triflumuron methoxyfenozide tebufenozide azadirachtin thuringiensis methomyl oxamyl pirimicarb fenvalerate fluvalinate etofenprox beauveria afidopyropen',
  akarisit: 'hexythiazox etoxazole clofentezine bifenazate acequinocyl fenpyroximate pyridaben tebufenpyrad fenbutatin propargite amitraz cyflumetofen spirodiclofen fluacrypyrim',
};
// Aynı kimyasal ailenin ortak son ekleri.
const FAMILY: Record<keyof typeof LISTS, RegExp> = {
  herbisit: /sulfuron|2[.,]\s*4\s*-?\s*d\b/, fungisit: /konazol|strobin|\bsulfur\b/, insektisit: /(?:metrin|halotrin|flutrin|bifentrin|permetrin)/, akarisit: /$^/,
};
const NAME: Record<keyof typeof LISTS, RegExp> = {
  herbisit: /herbisi[td]|\bot ilasi|iabansi ot/, fungisit: /fungisi[td]|mantar ilasi/, insektisit: /insektisi[td]|bosek ilasi/, akarisit: /akarisi[td]/,
};
// İngilizce sondaki "e" Türkçede yazılmaz: glyphosate / glifosat.
const WORDS = Object.fromEntries(Object.entries(LISTS).map(([k, v]) => [k, v.split(' ').map((w) => foldChemical(w).replace(/e$/, ''))])) as Record<keyof typeof LISTS, string[]>;

export function productKind(p: { category: 'ilac' | 'gubre'; productName: string; activeIngredients?: string | null }): ProductKind {
  if (p.category === 'gubre') return 'gubre';
  const kinds = Object.keys(LISTS) as Array<keyof typeof LISTS>;
  const text = foldChemical(`${p.activeIngredients ?? ''} ${p.productName}`);
  const named = kinds.filter((k) => NAME[k].test(text));
  if (named.length === 1) return named[0];
  const found = kinds.filter((k) => FAMILY[k].test(text) || WORDS[k].some((w) => text.includes(w)));
  return found.length === 1 ? found[0] : 'ilac';
}
