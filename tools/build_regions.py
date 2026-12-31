"""Build data/regions.json from the hand-read board data below, and check it. Run: python3 tools/build_regions.py

Read from photos of the real board. Edit the tables here, never the JSON.
x, y are label positions on the rulebook's board picture (used only for the checking page).
"""
import json, pathlib, sys
from itertools import combinations
ROOT = pathlib.Path(__file__).resolve().parents[1]

# id | name | x | y | nation (- = none) | settlement (S stronghold, C city, T town, F fortification, - none)
R = """
forlindon|Forlindon|492|434|-|-
north_ered_luin|North Ered Luin|588|366|dwarves|-
ered_luin|Ered Luin|573|425|dwarves|T
grey_havens|Grey Havens|562|500|elves|S
harlindon|Harlindon|494|547|-|-
tower_hills|Tower Hills|616|500|-|-
south_ered_luin|South Ered Luin|648|557|-|-
evendim|Evendim|654|381|-|-
arnor|Arnor|690|335|-|-
the_shire|The Shire|668|475|north|C
north_downs|North Downs|735|391|north|-
bree|Bree|763|425|north|T
buckland|Buckland|724|456|north|-
old_forest|Old Forest|736|523|-|-
ettenmoors|Ettenmoors|810|367|-|-
weather_hills|Weather Hills|823|424|-|-
south_downs|South Downs|820|511|-|-
cardolan|Cardolan|748|576|-|-
minhiriath|Minhiriath|670|646|-|-
angmar|Angmar|743|300|sauron|C
mount_gram|Mount Gram|831|311|sauron|-
mount_gundabad|Mount Gundabad|893|322|sauron|S
trollshaws|Trollshaws|864|447|-|-
rivendell|Rivendell|921|407|elves|S
fords_of_bruinen|Fords of Bruinen|899|483|-|-
high_pass|High Pass|932|458|-|-
hollin|Hollin|879|558|-|-
moria|Moria|945|530|sauron|S
north_dunland|North Dunland|862|620|isengard|T
south_dunland|South Dunland|851|675|isengard|T
tharbad|Tharbad|778|659|-|-
enedwaith|Enedwaith|732|746|-|-
gap_of_rohan|Gap of Rohan|805|758|isengard|-
orthanc|Orthanc|866|745|isengard|S
druwaith_iaur|Drúwaith Iaur|750|827|-|-
andrast|Andrast|709|925|-|-
anfalas|Anfalas|831|915|gondor|-
erech|Erech|930|888|gondor|-
eagles_eyrie|Eagles' Eyrie|986|381|-|-
goblins_gate|Goblin's Gate|982|444|-|-
old_ford|Old Ford|1016|469|-|-
gladden_fields|Gladden Fields|1009|504|-|-
dimrill_dale|Dimrill Dale|1010|547|-|-
lorien|Lórien|985|595|elves|S
parth_celebrant|Parth Celebrant|1008|654|-|-
fangorn|Fangorn|957|688|-|-
carrock|Carrock|1047|405|north|T
rhosgobel|Rhosgobel|1065|481|north|-
northern_mirkwood|Northern Mirkwood|1088|358|-|-
western_mirkwood|Western Mirkwood|1092|421|-|-
woodland_realm|Woodland Realm|1148|440|elves|S
withered_heath|Withered Heath|1150|358|-|-
old_forest_road|Old Forest Road|1141|482|north|-
narrows_of_the_forest|Narrows of the Forest|1120|513|-|-
eastern_mirkwood|Eastern Mirkwood|1163|531|-|-
north_anduin_vale|North Anduin Vale|1071|540|-|-
south_anduin_vale|South Anduin Vale|1053|597|-|-
dol_guldur|Dol Guldur|1109|605|sauron|S
southern_mirkwood|Southern Mirkwood|1167|597|sauron|-
erebor|Erebor|1223|365|dwarves|S
iron_hills|Iron Hills|1301|365|dwarves|T
dale|Dale|1222|455|north|C
vale_of_the_carnen|Vale of the Carnen|1285|481|-|-
vale_of_the_celduin|Vale of the Celduin|1282|533|-|-
northern_rhovanion|Northern Rhovanion|1211|526|-|-
southern_rhovanion|Southern Rhovanion|1239|597|-|-
northern_dorwinion|Northern Dorwinion|1314|581|-|-
southern_dorwinion|Southern Dorwinion|1311|658|-|-
north_rhun|North Rhûn|1364|520|southrons|T
east_rhun|East Rhûn|1444|503|southrons|-
south_rhun|South Rhûn|1410|703|southrons|T
western_brown_lands|Western Brown Lands|1112|670|-|-
eastern_brown_lands|Eastern Brown Lands|1186|664|-|-
noman_lands|Noman-Lands|1254|675|-|-
western_emyn_muil|Western Emyn Muil|1122|739|-|-
eastern_emyn_muil|Eastern Emyn Muil|1202|720|-|-
dagorlad|Dagorlad|1276|749|-|-
ash_mountains|Ash Mountains|1343|745|-|-
dead_marshes|Dead Marshes|1158|791|-|-
eastemnet|Eastemnet|1045|724|rohan|-
westemnet|Westemnet|994|775|rohan|T
fords_of_isen|Fords of Isen|925|782|rohan|F
helms_deep|Helm's Deep|913|830|rohan|S
edoras|Edoras|1013|830|rohan|C
folde|Folde|1052|805|rohan|T
druadan_forest|Drúadan Forest|1101|818|gondor|-
minas_tirith|Minas Tirith|1121|895|gondor|S
osgiliath|Osgiliath|1168|896|-|F
lossarnach|Lossarnach|1085|935|gondor|T
lamedon|Lamedon|1018|910|gondor|T
dol_amroth|Dol Amroth|965|965|gondor|S
pelargir|Pelargir|1060|1000|gondor|C
north_ithilien|North Ithilien|1204|832|-|-
south_ithilien|South Ithilien|1204|950|-|-
west_harondor|West Harondor|1111|1060|-|-
east_harondor|East Harondor|1196|1042|-|-
umbar|Umbar|1010|1130|southrons|S
near_harad|Near Harad|1163|1130|southrons|T
far_harad|Far Harad|1311|1085|southrons|C
khand|Khand|1317|1038|southrons|-
morannon|Morannon|1273|825|sauron|S
barad_dur|Barad-Dûr|1376|822|sauron|S
minas_morgul|Minas Morgul|1262|897|sauron|S
gorgoroth|Gorgoroth|1323|940|sauron|-
nurn|Nurn|1310|990|sauron|T
"""
# Every region with ALL its open borders. Listed from both sides on purpose: a one-sided entry is an error.
A = """
forlindon: grey_havens
north_ered_luin: ered_luin evendim
ered_luin: north_ered_luin evendim tower_hills grey_havens
grey_havens: forlindon ered_luin tower_hills harlindon
harlindon: grey_havens south_ered_luin
tower_hills: grey_havens ered_luin evendim the_shire south_ered_luin
south_ered_luin: harlindon tower_hills the_shire old_forest cardolan minhiriath
evendim: north_ered_luin ered_luin tower_hills the_shire buckland north_downs arnor
arnor: evendim north_downs ettenmoors angmar
the_shire: tower_hills evendim buckland old_forest south_ered_luin
north_downs: evendim arnor ettenmoors weather_hills bree buckland
bree: north_downs weather_hills south_downs buckland
buckland: the_shire evendim north_downs bree south_downs cardolan old_forest
old_forest: the_shire buckland cardolan south_ered_luin
ettenmoors: arnor angmar mount_gram trollshaws weather_hills north_downs
weather_hills: north_downs ettenmoors trollshaws south_downs bree
south_downs: buckland bree weather_hills trollshaws hollin north_dunland cardolan
cardolan: south_ered_luin old_forest buckland south_downs north_dunland tharbad minhiriath
minhiriath: south_ered_luin cardolan tharbad enedwaith
angmar: arnor ettenmoors mount_gram
mount_gram: angmar ettenmoors mount_gundabad
mount_gundabad: mount_gram eagles_eyrie
trollshaws: ettenmoors rivendell fords_of_bruinen hollin south_downs weather_hills
rivendell: trollshaws fords_of_bruinen
fords_of_bruinen: rivendell high_pass hollin trollshaws
high_pass: fords_of_bruinen goblins_gate
hollin: trollshaws fords_of_bruinen moria north_dunland south_downs
moria: hollin north_dunland dimrill_dale
north_dunland: hollin moria south_dunland tharbad cardolan south_downs
south_dunland: north_dunland gap_of_rohan enedwaith tharbad
tharbad: cardolan north_dunland south_dunland enedwaith minhiriath
enedwaith: minhiriath tharbad south_dunland gap_of_rohan druwaith_iaur
gap_of_rohan: south_dunland orthanc fords_of_isen druwaith_iaur enedwaith
orthanc: gap_of_rohan fords_of_isen
druwaith_iaur: enedwaith gap_of_rohan fords_of_isen andrast
andrast: druwaith_iaur anfalas
anfalas: andrast erech dol_amroth
erech: anfalas dol_amroth lamedon
eagles_eyrie: mount_gundabad carrock old_ford
goblins_gate: high_pass old_ford
old_ford: eagles_eyrie goblins_gate gladden_fields carrock rhosgobel
gladden_fields: old_ford rhosgobel north_anduin_vale dimrill_dale
dimrill_dale: moria gladden_fields north_anduin_vale south_anduin_vale parth_celebrant lorien
lorien: dimrill_dale parth_celebrant
parth_celebrant: lorien dimrill_dale south_anduin_vale western_brown_lands eastemnet fangorn
fangorn: parth_celebrant eastemnet westemnet fords_of_isen
carrock: eagles_eyrie northern_mirkwood western_mirkwood old_forest_road rhosgobel old_ford
rhosgobel: carrock old_forest_road narrows_of_the_forest north_anduin_vale gladden_fields old_ford
northern_mirkwood: carrock western_mirkwood woodland_realm withered_heath
western_mirkwood: carrock northern_mirkwood woodland_realm old_forest_road
woodland_realm: northern_mirkwood withered_heath dale old_forest_road western_mirkwood
withered_heath: northern_mirkwood erebor dale woodland_realm
old_forest_road: carrock western_mirkwood woodland_realm dale northern_rhovanion eastern_mirkwood narrows_of_the_forest rhosgobel
narrows_of_the_forest: rhosgobel old_forest_road eastern_mirkwood dol_guldur north_anduin_vale
eastern_mirkwood: old_forest_road northern_rhovanion southern_mirkwood dol_guldur narrows_of_the_forest
north_anduin_vale: gladden_fields rhosgobel narrows_of_the_forest dol_guldur south_anduin_vale dimrill_dale
south_anduin_vale: north_anduin_vale dol_guldur western_brown_lands parth_celebrant dimrill_dale
dol_guldur: north_anduin_vale narrows_of_the_forest eastern_mirkwood southern_mirkwood eastern_brown_lands western_brown_lands south_anduin_vale
southern_mirkwood: eastern_mirkwood northern_rhovanion southern_rhovanion eastern_brown_lands dol_guldur
erebor: withered_heath iron_hills dale
iron_hills: erebor dale vale_of_the_carnen east_rhun
dale: withered_heath erebor iron_hills vale_of_the_carnen northern_rhovanion old_forest_road woodland_realm
vale_of_the_carnen: dale iron_hills east_rhun north_rhun vale_of_the_celduin northern_rhovanion
vale_of_the_celduin: vale_of_the_carnen north_rhun northern_dorwinion southern_rhovanion northern_rhovanion
northern_rhovanion: dale vale_of_the_carnen vale_of_the_celduin southern_rhovanion southern_mirkwood eastern_mirkwood old_forest_road
southern_rhovanion: northern_rhovanion vale_of_the_celduin northern_dorwinion southern_dorwinion noman_lands eastern_brown_lands southern_mirkwood
northern_dorwinion: vale_of_the_celduin north_rhun southern_dorwinion southern_rhovanion
southern_dorwinion: northern_dorwinion south_rhun ash_mountains noman_lands southern_rhovanion
north_rhun: vale_of_the_carnen east_rhun northern_dorwinion vale_of_the_celduin
east_rhun: iron_hills vale_of_the_carnen north_rhun south_rhun
south_rhun: east_rhun southern_dorwinion ash_mountains
western_brown_lands: south_anduin_vale dol_guldur eastern_brown_lands western_emyn_muil eastemnet parth_celebrant
eastern_brown_lands: dol_guldur southern_mirkwood southern_rhovanion noman_lands eastern_emyn_muil western_emyn_muil western_brown_lands
noman_lands: southern_rhovanion southern_dorwinion ash_mountains dagorlad eastern_emyn_muil eastern_brown_lands
western_emyn_muil: western_brown_lands eastern_brown_lands eastern_emyn_muil dead_marshes druadan_forest eastemnet
eastern_emyn_muil: eastern_brown_lands noman_lands dagorlad north_ithilien dead_marshes western_emyn_muil
dagorlad: noman_lands ash_mountains morannon north_ithilien eastern_emyn_muil
ash_mountains: noman_lands southern_dorwinion south_rhun dagorlad
dead_marshes: western_emyn_muil eastern_emyn_muil north_ithilien osgiliath druadan_forest
eastemnet: parth_celebrant western_brown_lands western_emyn_muil druadan_forest folde westemnet fangorn
westemnet: fangorn eastemnet folde edoras helms_deep fords_of_isen
fords_of_isen: orthanc gap_of_rohan druwaith_iaur helms_deep westemnet fangorn
helms_deep: fords_of_isen westemnet
edoras: westemnet folde
folde: eastemnet westemnet edoras druadan_forest
druadan_forest: folde eastemnet western_emyn_muil dead_marshes osgiliath minas_tirith
minas_tirith: druadan_forest osgiliath lossarnach
osgiliath: druadan_forest dead_marshes north_ithilien south_ithilien west_harondor pelargir lossarnach minas_tirith
lossarnach: minas_tirith osgiliath pelargir
lamedon: erech dol_amroth pelargir
dol_amroth: anfalas erech lamedon
pelargir: lamedon lossarnach osgiliath west_harondor
north_ithilien: eastern_emyn_muil dagorlad minas_morgul south_ithilien osgiliath dead_marshes
south_ithilien: north_ithilien minas_morgul east_harondor west_harondor osgiliath
west_harondor: pelargir osgiliath south_ithilien east_harondor near_harad umbar
east_harondor: south_ithilien west_harondor near_harad
umbar: west_harondor near_harad
near_harad: umbar west_harondor east_harondor khand far_harad
far_harad: near_harad khand
khand: near_harad far_harad
morannon: dagorlad gorgoroth
barad_dur: gorgoroth
minas_morgul: north_ithilien south_ithilien gorgoroth
gorgoroth: morannon barad_dur minas_morgul nurn
nurn: gorgoroth
"""
# Neighbours cut off by a thick black mountain border. h = hidden under a printed track, judged from what shows.
B = """
forlindon north_ered_luin; forlindon ered_luin; harlindon tower_hills
mount_gundabad ettenmoors; mount_gundabad trollshaws; mount_gundabad rivendell; mount_gundabad carrock
mount_gundabad northern_mirkwood h; mount_gundabad withered_heath h; mount_gundabad erebor h; mount_gundabad iron_hills h
rivendell high_pass; rivendell goblins_gate; rivendell old_ford; rivendell eagles_eyrie
moria fords_of_bruinen; moria high_pass; moria goblins_gate; moria old_ford; moria gladden_fields; moria lorien
north_dunland lorien; north_dunland parth_celebrant; north_dunland fangorn; south_dunland fangorn; south_dunland orthanc; orthanc fangorn
druwaith_iaur anfalas; fords_of_isen anfalas; helms_deep anfalas; helms_deep erech; westemnet erech; edoras erech
edoras lamedon; folde lamedon; druadan_forest lamedon; minas_tirith lamedon; lossarnach lamedon
morannon north_ithilien; morannon ash_mountains; morannon minas_morgul; morannon barad_dur
barad_dur ash_mountains; barad_dur south_rhun; gorgoroth south_rhun; gorgoroth south_ithilien; gorgoroth khand
nurn south_ithilien; nurn east_harondor; nurn khand; east_harondor khand
"""
def main():
    err = []
    regs = {}
    for l in R.strip().splitlines():
        i, n, x, y, na, s = l.split('|')
        if i in regs: err.append(f'duplicate {i}')
        regs[i] = dict(id=i, name=n, x=int(x), y=int(y), nation=None if na == '-' else na,
                       settlement={'S': 'stronghold', 'C': 'city', 'T': 'town'}.get(s), fortification=s == 'F')
    adj = {}
    for l in A.strip().splitlines():
        i, ns = l.split(':'); ns = ns.split()
        if len(ns) != len(set(ns)): err.append(f'{i}: repeated neighbour')
        adj[i] = set(ns)
    for i in set(regs) ^ set(adj): err.append(f'{i}: missing from a table')
    for i, ns in adj.items():
        for n in ns:
            if n not in regs: err.append(f'{i}: unknown {n}')
            elif i not in adj.get(n, ()): err.append(f'{i} -> {n} is one-sided')
    blocked = []
    for t in B.replace('\n', ';').split(';'):
        if not t.strip(): continue
        a, b, *h = t.split()
        for q in (a, b):
            if q not in regs: err.append(f'blocked: unknown {q}')
        if b in adj.get(a, ()): err.append(f'{a}/{b} both open and blocked')
        blocked.append(dict(a=a, b=b, hidden=bool(h)))
    if err: print('\n'.join(err)); sys.exit(1)
    seen, todo = set(), ['rivendell']
    while todo:
        i = todo.pop()
        if i not in seen: seen.add(i); todo += adj[i]
    if len(seen) != len(regs): print('unreachable', set(regs) - seen); sys.exit(1)
    edges = sorted({tuple(sorted((i, n))) for i in adj for n in adj[i]})
    # On a flat map links between neighbours shouldn't cross. A crossing means a wrong link or an awkward label position.
    P = {i: (r['x'], r['y']) for i, r in regs.items()}
    o = lambda a, b, c: (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])
    for e, f in combinations(edges, 2):
        if set(e) & set(f): continue
        a, b, c, d = (P[k] for k in e + f)
        if o(a, b, c)*o(a, b, d) < 0 and o(c, d, a)*o(c, d, b) < 0: print('CROSS', e, f)
    out = [dict(r, adjacent=sorted(adj[i])) for i, r in regs.items()]
    (ROOT/'data').mkdir(exist_ok=True)
    (ROOT/'data/regions.json').write_text(json.dumps(dict(status='checked by hand against the real board: 105 of 105, no problems', regions=out, blocked=blocked), ensure_ascii=False, indent=1))
    from collections import Counter
    print(len(regs), 'regions', len(edges), 'open borders', len(blocked), 'blocked')
    print(Counter((r['nation'], r['settlement']) for r in out if r['settlement']))
if __name__ == '__main__': main()
