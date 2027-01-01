/** Raw materials only some races use, the works that dig them and where they lie. Some always lie in other people's lands: a reason to trade, or not to. */
const works = (id: string, name: string, resource: string, text: string, occupation: string) =>
  ({ id, name, description: text, resource, cost: { gold: 26, wood: 10 }, days: 30, jobs: 2, occupation, upkeep: { gold: .3 } });
const spread = (resource: string, text: string) => text.trim().split(/\s+/).map((entry) => {
  const [place, amount] = entry.split(":");
  return [`s_${place}`, resource, Number(amount)] as const;
});

const resources = {
  gnome: [
    { id: "cogparts", name: "Części zębate", description: "Sprężyny, tryby i śrubki. Gnomy nie wyrzucają żadnej, inni nie wiedzą, do czego służą.", icon: "res-cogparts", color: "#c9a25a", topBar: true, usedBy: ["gnome"] },
    { id: "sparkcrystal", name: "Kryształ iskrowy", description: "Kryształ, który kopie prądem. Napędza gnomie wynalazki, inni sprzedają go w rękawicach.", icon: "res-sparkcrystal", color: "#6ad0e8", topBar: true, usedBy: ["gnome"] },
  ],
  troll: [
    { id: "mojo_root", name: "Korzeń mojo", description: "Fioletowy korzeń, który sam się rusza. Trolle warzą z niego lekarstwa i klątwy, inni go sprzedają.", icon: "res-mojo-root", color: "#a86ac8", topBar: true, usedBy: ["troll"] },
    { id: "spiritbone", name: "Kość duchów", description: "Stara kość, w której coś jeszcze mieszka. Na maski, proce i wybrańców loa.", icon: "res-spiritbone", color: "#e6dcc0", topBar: true, usedBy: ["troll"] },
  ],
  orc: [
    { id: "bloodiron", name: "Krwawa ruda", description: "Ruda czerwona jak rozcięta dłoń. Orkowie kują z niej najlepsze topory, inne ludy mogą ją sprzedać.", icon: "res-bloodiron", color: "#c8452f", topBar: true, usedBy: ["orc"] },
    { id: "ochre", name: "Bojowa ochra", description: "Czerwona ziemia na farbę wojenną. Bez niej żaden okrzyk nie brzmi jak trzeba.", icon: "res-ochre", color: "#d9893b", topBar: true, usedBy: ["orc"] },
  ],
  tauren: [
    { id: "windstone", name: "Kamień wiatru", description: "Lekki, błękitny i lekko buczy. Taureni osadzają go w oczach totemów, inni używają go jako przycisku do papieru.", icon: "res-windstone", color: "#8fd0d6", topBar: true, usedBy: ["tauren"] },
    { id: "ancestor_sage", name: "Ziele przodków", description: "Srebrzysta szałwia, której dym otwiera rytuały pór roku. Dla innych ludów to droga przyprawa.", icon: "res-ancestor-sage", color: "#9fc79a", topBar: true, usedBy: ["tauren"] },
  ],
  human: [
    { id: "brightsilver", name: "Jasne srebro", description: "Srebro, które świeci własnym światłem. Ludzie robią z niego relikwie i zbroje templariuszy.", icon: "res-brightsilver", color: "#dfe6ef", topBar: true, usedBy: ["human"] },
  ],
};
const buildings = {
  gnome: [
    works("scrap_yard", "Składowisko części", "cogparts", "Przebiera złom na części zębate. Używają ich gnomy, inne ludy mogą nimi handlować.", "artisan"),
    works("spark_dig", "Szyb iskrowy", "sparkcrystal", "Wydobywa kryształ iskrowy. Używają go gnomy, inne ludy mogą nim handlować.", "miner"),
  ],
  troll: [
    works("mojo_grove", "Zagajnik mojo", "mojo_root", "Zbiera korzeń mojo. Używają go trolle, inne ludy mogą nim handlować.", "farmer"),
    works("spiritbone_dig", "Wykopisko kości duchów", "spiritbone", "Wydobywa kość duchów. Używają jej trolle, inne ludy mogą nią handlować.", "miner"),
  ],
  orc: [
    works("bloodiron_pit", "Kopalnia krwawej rudy", "bloodiron", "Wydobywa krwawą rudę. Używają jej orkowie, inne ludy mogą nią handlować.", "miner"),
    works("ochre_dig", "Odkrywka ochry", "ochre", "Zbiera bojową ochrę. Używają jej orkowie, inne ludy mogą nią handlować.", "miner"),
  ],
  tauren: [
    works("windstone_ledge", "Półka kamienia wiatru", "windstone", "Wydobywa kamień wiatru. Używają go taureni, inne ludy mogą nim handlować.", "miner"),
    works("sage_meadow", "Łąka ziela przodków", "ancestor_sage", "Zbiera ziele przodków. Używają go taureni, inne ludy mogą nim handlować.", "farmer"),
  ],
  human: [works("brightsilver_mine", "Kopalnia jasnego srebra", "brightsilver", "Wydobywa jasne srebro. Używają go ludzie, inne ludy mogą nim handlować.", "miner")],
};
const places = {
  gnome: [
    ...spread("cogparts", `gnomeregan_reclamation_camp:2 gnomeregan:4 brewnall_village:1 steelgrills_depot:2 ironbands_excavation:2 booty_bay:1 menethil_harbor:1 thelsamar:1 uldaman:2`),
    ...spread("sparkcrystal", `gnomeregan_reclamation_camp:1 gnomeregan:3 shimmer_ridge:2 shimmer_ridge_caves:2 iceflow_lake:1 thorium_point:1 ironbands_excavation:1 stonewrought_dam:2`),
    // The camp has to feed itself.
    ...spread("food", `gnomeregan_reclamation_camp:3 brewnall_village:3`),
    ...spread("wood", `gnomeregan_reclamation_camp:2`),
    ...spread("gold", `gnomeregan_reclamation_camp:7`),
  ],
  troll: [
    ...spread("mojo_root", `senjin_village:2 revantusk_village:2 echo_isles:3 jagged_reef:1 kurzens_compound:1 jaguero_isle:2 ratchet:1 stonard:2 tranquillien:1 zulaman:3`),
    ...spread("spiritbone", `senjin_village:1 revantusk_village:1 kolkar_crag:2 echo_isles:2 the_altar_of_zul:2 crystalvein_mine:1 valley_of_trials:1 razor_hill:1 kargath:1 gurubashi_arena:2 ruins_of_jubuwal:1`),
    // Sen'jin has to feed its own.
    ...spread("food", `senjin_village:2 echo_isles:2 revantusk_village:1`),
    ...spread("wood", `senjin_village:2 echo_isles:2 revantusk_village:1`),
    ...spread("gold", `senjin_village:7 revantusk_village:7`),
  ],
  orc: [
    ...spread("bloodiron", `orgrimmar:1 drygulch_ravine:2 durotar_red_quarry:2 skull_rock:2 thunder_ridge:2 ragefire_chasm:3 boulder_lode_mine:2 the_dry_hills:1
      ironstone_camp:2 bael_modan:1 stonetalon_peak:1 windshear_mine:2 dreadmaul_hold:3 dreadmaul_rock:1 stonard:2 blackrock_stronghold:2  dustwallow_bay:1
      fargodeep_mine:1 jangolode_mine:1 hammerfall:2 tarren_mill:1 ironbands_excavation:1 renders_valley:2 renders_camp:2 thorium_point:1`),
    ...spread("ochre", `razor_hill:2 orgrimmar:1 razorwind_canyon:2 senjin_village:1 tiragarde_keep:1 camp_taurajo:1 the_crossroads:1 far_watch_post:2 kargath:2 the_dustbowl:1
      dust_plains:1 freewind_post:1 red_rocks:1 mirage_raceway:1 gadgetzan:1 hammerfall:1  stonard:1 splintertree_post:1 bloodvenom_post:1 lakeshire:1 kargathia_outpost:1 dreadmaul_hold:1 dreadmaul_post:1`),
    // The river and the pens: Durotar has to feed its own.
    ...spread("food", `southfury_ferry:3 southfury_riverbank:3 jaggedswine_farm:2 rocktusk_farm:2 bladefist_bay:2 orgrimmar_outer_ridge:2 southfury_bend:2`),
    ...spread("wood", `southfury_ferry:1 orgrimmar_zeppelin_tower:1 dranoshar_yards:2`),
  ],
  tauren: [
    ...spread("windstone", `thunder_bluff:1 windfury_ridge:3 westwind_cliffs:2 red_rocks:2 windbreak_canyon:2 freewind_post:2 stonetalon_peak:3 sun_rock_retreat:2 mirkfallon_lake:1 highperch:2
      windstone_field:3 darkcloud_pinnacle:2 thunder_ridge:1 shadowprey_village:1 the_great_lift:2 camp_mojache:1 aerie_peak:2 chillwind_camp:1 the_loch:1 stonewrought_dam:1
      stonewatch_keep:1 ridgepoint_tower:1 sentinel_hill:1 frostmane_hold:1`),
    ...spread("ancestor_sage", `thunder_bluff:1 bloodhoof_village:2 thunderhorn_well:2 winterhoof_well:2 wildmane_water_well:2 the_golden_plains:2 red_cloud_mesa:2 tauren_ancestor_mounds:3 camp_narache:2
      camp_taurajo:2 kodo_graze:1 camp_mojache:2 ghost_walker_post:2 kodo_graveyard:1 nijels_point:1 moonglade_dream_path:3 nighthaven:3 the_crossroads:1 feathermoon_stronghold:1 brill:1 goldshire:1 tranquil_gardens:2 emerald_refuge:2`),
    // Mulgore is short of timber and trade; the rises of the city have both in small measure.
    ...spread("wood", `hunter_bluff:2 westwind_cliffs:2 wildmane_water_well:1`),
    ...spread("gold", `elder_rise:2 cougars_rise:1 red_rocks:1`),
  ],
  human: [
    ...spread("brightsilver", `stormwind:1 northshire:2 stonemasons_quarry:1 jasperlode_mine:2 jangolode_mine:2 stendels_pond:1 hearthglen_mine:3 hearthglen:2 uthers_rest:3 arathi_gold_mine:2 the_tower_of_arathor:2 refuge_pointe:2
      lakeshire:1 darkshire:1 raven_hill:1 southshore:1 dalaran_crater:2 theramore_isle:2 chillwind_camp:1 lights_hope_chapel:3 tyrs_hand:3 scarlet_monastery:2 echo_ridge_mine:1 olsens_farthing:1
      the_sepulcher:1 menethil_harbor:1 northpass_tower:2 boulder_lode_mine:1 auberdine:1 silverwind_refuge:2 the_talon_den:1`),
  ],
};

/** Places the map does not know are dropped (reported by build.ts). */
export function ground(race: keyof typeof resources, known: ReadonlySet<string>, missing: string[]) {
  const deposits: Record<string, Record<string, number>> = {};
  for (const [place, resource, amount] of places[race]) {
    if (!known.has(place)) { missing.push(place); continue; }
    (deposits[place] ??= {})[resource] = amount;
  }
  return { resources: resources[race], buildings: buildings[race], deposits };
}
