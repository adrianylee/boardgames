// Featherfield bird deck. An original selection of real species with costs, points and
// powers assigned for this table. One row per bird:
//   name | latin | habitats (f woodland, g meadow, w wetland) | cost | points | nest | egg limit | length cm | power | art | colours
// cost: w worm, s seed, f fish, b berry, m mouse, n nectar, * any food. "w/s" means worm OR seed. Empty means free.
// nest: c cup, v cavity, g ground, p platform, * any. Power codes are read by POWERS in rules.js.

const BASE = `
American Robin|Turdus migratorius|fg|w/b|1|c|4|43|td|song|#5b4a3c #c8642f #3b3029
Northern Cardinal|Cardinalis cardinalis|f|sb|3|c|5|30|gs:b|crest|#c4262e #c4262e #2a1a1a
Blue Jay|Cyanocitta cristata|f|sb|3|c|2|41|gfc:s|crest|#3d6fb6 #e8eef2 #1d2b3d
Black-capped Chickadee|Poecile atricapillus|f|ws|1|v|4|20|gfc:s|song|#8a8d88 #eee6d6 #1b1b1b
Tufted Titmouse|Baeolophus bicolor|f|ws|2|v|3|25|gfc:s|crest|#8f969c #e9e1d4 #8f969c
Downy Woodpecker|Dryobates pubescens|f|ws|3|v|2|30|gf:w|wood|#2c2c2c #f2efe8 #d1342c
Pileated Woodpecker|Dryocopus pileatus|f|ww|4|v|2|74|gs:w|wood|#1e1e1e #2a2a2a #d32a2a
Northern Flicker|Colaptes auratus|fg|w|2|v|5|50|gs:w|wood|#9a7a5a #e8d6b8 #c3352c
White-breasted Nuthatch|Sitta carolinensis|f|ws|2|v|4|28|cs:s|song|#7b8ea3 #f1ede6 #1d1d1d
Red-eyed Vireo|Vireo olivaceus|f|wb|3|c|2|25|Pe:c|song|#79813f #f1eedd #6a6f72
Cedar Waxwing|Bombycilla cedrorum|f|bb|3|c|3|30|td|crest|#b08b5e #e9d79a #2b2b2b
Wood Thrush|Hylocichla mustelina|f|wb|4|c|2|33|gf:w|song|#9a6a3e #f4ebdb #4a3528
Baltimore Oriole|Icterus galbula|f|wb|6|c|2|30|ag:b|song|#ef8a1c #ef8a1c #1b1b1b
Scarlet Tanager|Piranga olivacea|f|wb|4|c|2|29|Wd:1|song|#d6262b #d6262b #1b1b1b
Ruby-throated Hummingbird|Archilochus colubris|fg|b|2|c|2|10|ag:b|humm|#3f8a5a #ecebe0 #c2213a
Barred Owl|Strix varia|f|m|3|v|2|107|pd:m|owl|#8b7158 #e9dcc4 #4b3a2a
Great Horned Owl|Bubo virginianus|f|mmm|8|v|2|112|pd:m|owl|#7a6248 #d9c5a2 #3a2c20
Eastern Screech-Owl|Megascops asio|f|m|4|v|4|51|pd:m|owl|#8c8a84 #d6d1c7 #3c3a36
Red-tailed Hawk|Buteo jamaicensis|fg|mm|5|p|2|122|pl:75|raptor|#7b5a3e #efe4d2 #b4532c
Cooper's Hawk|Accipiter cooperii|f|m|3|p|2|70|pl:75|raptor|#4c5a66 #e8d2b8 #c0683c
Sharp-shinned Hawk|Accipiter striatus|f|w|2|p|2|58|pl:30|raptor|#4f5d69 #ead1b5 #b8653a
Wild Turkey|Meleagris gallopavo|fg|sb*|8|g|5|130||game|#5a4636 #6e5a46 #c63a2e
Ruffed Grouse|Bonasa umbellus|f|wb|4|g|5|56|Wl:2|game|#8a6a4c #d8c4a2 #3a2a1e
Mourning Dove|Zenaida macroura|fg|s|0|p|5|46|lt|dove|#b29e86 #dcc8b0 #6d8aa3
Common Grackle|Quiscalus quiscula|fgw|*|3|c|3|43|ad|corvid|#22243a #24263a #4b3a7a
American Crow|Corvus brachyrhynchos|fgw|*|4|p|2|99|ef|corvid|#151515 #1c1c1c #2a2a3a
Common Raven|Corvus corax|fg|**|5|p|2|135|ef|corvid|#0f0f12 #15151a #262638
Brown-headed Cowbird|Molothrus ater|g|s|3|*|0|36|Pe:c|song|#1d1d1d #1d1d1d #5a4636
House Wren|Troglodytes aedon|fg|w|1|v|5|15|Wl:1|song|#8a6a4a #d8c6aa #5a4636
Carolina Wren|Thryothorus ludovicianus|f|w|4|v|4|29|Wd:1|song|#a0643a #e5c49a #ffffff
Eastern Bluebird|Sialia sialis|g|wb|4|v|5|31|Pg:w|song|#3d74c4 #c9733c #e9e4dc
Tree Swallow|Tachycineta bicolor|gw|w|3|v|4|35|td|swift|#2b5b8a #f3f2ee #1d3a5a
Barn Swallow|Hirundo rustica|gw|w|1|c|3|34|td|swift|#24427a #d9945a #b04a2e
Purple Martin|Progne subis|gw|w|5|v|3|41|Pg:w|swift|#2a2c5a #2a2c5a #121226
Chimney Swift|Chaetura pelagica|g|w|3|v|2|36|td|swift|#3a3a36 #57544c #222220
Eastern Kingbird|Tyrannus tyrannus|fgw|wb|4|c|3|38|gf:w|song|#2c2c2e #f3f1ec #1a1a1a
Eastern Phoebe|Sayornis phoebe|fgw|w|3|c|4|27|gf:w|song|#55524c #ece7d4 #2a2a2a
Western Meadowlark|Sturnella neglecta|g|ws|2|g|5|41|ln:g|song|#9b7a4e #f0c73a #1b1b1b
Bobolink|Dolichonyx oryzivorus|g|ws|4|g|3|27|Pe:g|song|#1b1b1b #1b1b1b #f2e6b4
Dickcissel|Spiza americana|g|ws|4|g|3|26|tf:s|song|#8a7a5e #f1d34a #2a2a2a
Grasshopper Sparrow|Ammodramus savannarum|g|ws|2|g|2|20|la|song|#9a8466 #e6d6b5 #e9b23a
Song Sparrow|Melospiza melodia|fgw|ws|0|c|5|21|la|song|#7a5a44 #eee4d4 #5a3a2a
Chipping Sparrow|Spizella passerina|fg|ws|1|c|3|22|la|song|#8a7258 #e1ddd6 #b0502e
Dark-eyed Junco|Junco hyemalis|fg|ws|3|g|3|23|tf:s|song|#5e6266 #f1efe9 #e8c9a0
American Goldfinch|Spinus tristis|g|ss|3|c|3|23|Wg:s:2|song|#f1cf2a #f1cf2a #1b1b1b
House Finch|Haemorhous mexicanus|g|sb|3|c|5|25|td|song|#b8584c #e5d6c8 #7a5a48
Indigo Bunting|Passerina cyanea|fg|ws|5|c|3|20|tf:s|song|#2c5bbf #2c5bbf #1b2c5a
Horned Lark|Eremophila alpestris|g|s|5|g|4|33|tf:s|song|#a88866 #efe7da #1b1b1b
Killdeer|Charadrius vociferus|gw|ws|1|g|3|46|Wd:1|plover|#9b7a56 #f3efe6 #1b1b1b
Upland Sandpiper|Bartramia longicauda|g|w|5|g|4|56||wader|#9a7e5a #e9dcc4 #4a3a2a
Ring-necked Pheasant|Phasianus colchicus|g|ss*|5|g|4|80|Wg:s:1|game|#9a5a2e #2c6a4a #c02a2a
Northern Bobwhite|Colinus virginianus|g|ss|3|g|5|33|ln:g|game|#8a5e3a #e9dcc4 #1b1b1b
Greater Prairie-Chicken|Tympanuchus cupido|g|sb|5|g|2|71|Wl:1|game|#8a6a44 #e6d4b4 #e0a43a
Burrowing Owl|Athene cunicularia|g|wm|5|v|4|53|pd:m|owl|#8a6a4a #efe3cf #5a4636
American Kestrel|Falco sparverius|g|wm|5|v|3|56|pd:m|raptor|#c26a3a #efe1cf #3a5a8a
Northern Harrier|Circus hudsonius|gw|mm|3|g|2|109|pl:75|raptor|#8a8c90 #efe9df #3a3a3a
Swainson's Hawk|Buteo swainsoni|g|mm|5|p|2|130|pl:75|raptor|#6a4e38 #e7d9c2 #ab6a3e
Ferruginous Hawk|Buteo regalis|g|wm|6|p|2|142|pl:100|raptor|#a6603a #f0e6d6 #6a3a2a
Prairie Falcon|Falco mexicanus|g|m|5|p|2|99|pd:m|raptor|#a68a6a #f1e9dc #5a4636
Loggerhead Shrike|Lanius ludovicianus|g|wm|3|c|4|30|cs:m|song|#8f969c #f3f1ec #1b1b1b
Scissor-tailed Flycatcher|Tyrannus forficatus|g|ww|2|c|4|38|gf:w|swift|#c3c6c4 #f0c8b4 #2a2a2a
Turkey Vulture|Cathartes aura|fgw||1|g|2|170|pl:75|raptor|#2a2422 #2a2422 #c4524a
Black Vulture|Coragyps atratus|fg||2|g|2|141|pl:75|raptor|#1b1b1b #222 #6a6a6a
Sandhill Crane|Antigone canadensis|gw|ss|5|g|1|200|ad|heron|#a6a39e #c9c6c0 #c23a2e
Whooping Crane|Grus americana|w|sf|6|g|1|221|ag:s|heron|#f4f2ee #f4f2ee #c22a2a
Great Blue Heron|Ardea herodias|w|ff|5|p|2|183|pl:75|heron|#6f8296 #c9d2da #e2b23a
Great Egret|Ardea alba|w|ff|7|p|3|130|pl:100|heron|#f6f5f0 #f6f5f0 #e2b23a
Snowy Egret|Egretta thula|w|wf|4|p|2|104|Wd:1|heron|#f6f5f0 #f6f5f0 #1b1b1b
Green Heron|Butorides virescens|w|wf|4|p|3|66|gs:f|heron|#3a5a52 #8a4a3a #e2b23a
Black-crowned Night-Heron|Nycticorax nycticorax|w|*|9|p|2|112|pd:f|heron|#3a4a5a #e9e6df #c43a2a
American Bittern|Botaurus lentiginosus|w|wfm|7|g|2|107|Wp:w|heron|#8a6a48 #e6d6b8 #3a2a1e
Belted Kingfisher|Megaceryle alcyon|w|f|4|v|1|50|Wp:w|kingf|#5a7c9a #f3f1ec #c26a3a
Osprey|Pandion haliaetus|w|f|5|p|2|160|ag:f|raptor|#3a3028 #f4f2ec #1b1b1b
Bald Eagle|Haliaeetus leucocephalus|w|fff|9|p|1|203|pd:f|raptor|#3a2a1e #4a3a2a #f6f4ee
American White Pelican|Pelecanus erythrorhynchos|w|fff|5|g|1|274|td|pelican|#f4f2ee #f4f2ee #e3a23a
Double-crested Cormorant|Nannopterum auritum|w|ff|3|p|3|132|tk|sea|#1e2226 #2a2e32 #e2903a
Common Loon|Gavia immer|w|wf|6|g|1|117|pd:f|duck|#1b1b1b #f1efe9 #1b1b1b
Pied-billed Grebe|Podilymbus podiceps|w|w|0|p|3|59|Wd:1|duck|#7a6a58 #c8b8a2 #e9e6df
Mallard|Anas platyrhynchos|w|s|0|g|4|89|dr:1|duck|#2e7a4e #b8a68e #e2b23a
Wood Duck|Aix sponsa|w|s|4|v|4|73|dr:1|duck|#3a6a4e #c79a6a #c22a2a
Northern Pintail|Anas acuta|w|ws|1|g|4|86|dr:1|duck|#6a5e52 #f1efe9 #5a7a8a
Blue-winged Teal|Spatula discors|w|ws|2|g|4|58|dr:1|duck|#7a6450 #c9a882 #5a8ac4
Canvasback|Aythya valisineria|w|ws|5|g|2|86|dr:1|duck|#a24a2e #e9e6df #1b1b1b
Hooded Merganser|Lophodytes cucullatus|w|wf|5|v|2|61|dr:1|duck|#2c2420 #f2efe8 #a2643a
Canada Goose|Branta canadensis|w|ss|3|g|3|135|ad|duck|#6a5a4c #e2d8c8 #1b1b1b
Trumpeter Swan|Cygnus buccinator|w|sss|9|g|2|203||duck|#f6f5f0 #f6f5f0 #1b1b1b
American Coot|Fulica americana|w|s*|3|p|5|61|td|duck|#3a3a3e #4a4a4e #f2f0ea
Sora|Porzana carolina|w|ws|2|g|3|35|Wl:2|wader|#7a6a4e #8a8f94 #e8c23a
Spotted Sandpiper|Actitis macularius|w|w|2|g|3|37|Pe:g|wader|#8a7a5e #f3efe6 #3a2a1e
Wilson's Snipe|Gallinago delicata|w|w|5|g|2|46|Pe:g|wader|#7a5a3a #e3d3b8 #3a2a1e
Black-necked Stilt|Himantopus mexicanus|w|wf|4|g|2|74|Wd:2|wader|#1b1b1b #f6f5f0 #e47a8a
American Avocet|Recurvirostra americana|w|w|6|g|2|79|Pe:g|wader|#c48a5a #f6f5f0 #1b1b1b
Willet|Tringa semipalmata|w|wf|5|g|2|66|dr:1|wader|#9a8e7e #e9e4da #3a3a3a
Least Sandpiper|Calidris minutilla|w|w|3|g|3|28|tk|wader|#8a7458 #f3efe6 #a6a23a
Red-winged Blackbird|Agelaius phoeniceus|gw|ws|2|c|3|33|tf:s|song|#151515 #151515 #e0392b
Yellow-headed Blackbird|Xanthocephalus xanthocephalus|w|ws|4|c|3|38|tf:s|song|#1b1b1b #f0c43a #f0c43a
Marsh Wren|Cistothorus palustris|w|w|2|c|5|15|la|song|#7a5a3e #e8dcc8 #3a2a1e
Common Yellowthroat|Geothlypis trichas|w|w|1|c|4|17|Wd:1|song|#79813f #f2d33a #1b1b1b
Prothonotary Warbler|Protonotaria citrea|w|ws|6|v|4|22|Pe:v|song|#f0c02a #f0c02a #6a7a8a
Yellow Warbler|Setophaga petechia|fw|w|1|c|4|20|td|song|#e9c83a #f2db54 #c46a3a
Ring-billed Gull|Larus delawarensis|w|w/f|4|g|2|124|ef|sea|#b9c3cc #f4f3ef #f0c03a
Laughing Gull|Leucophaeus atricilla|w|w/f|2|g|2|102|td|sea|#5a5e66 #f4f3ef #1b1b1b
Black Skimmer|Rynchops niger|w|ff|6|g|2|112|pd:f|sea|#151515 #f4f3ef #e2483a
Forster's Tern|Sterna forsteri|w|wf|4|g|2|79|dr:1|sea|#cfd6dc #f4f3ef #1b1b1b
Anhinga|Anhinga anhinga|w|ff|6|p|2|114|pd:f|sea|#1b1b1b #2a2a2a #c4c0b4
Roseate Spoonbill|Platalea ajaja|w|wf|6|p|2|127|Wb|wader|#e88aa6 #f3c3cf #6a8a6a
Wood Stork|Mycteria americana|w|fff|6|p|2|155||heron|#f4f2ee #f4f2ee #3a3a3a
White Ibis|Eudocimus albus|w|ww|5|p|2|97|Wb|wader|#f6f5f0 #f6f5f0 #e2563a
Limpkin|Aramus guarauna|w|ww|4|p|2|102|gs:w|wader|#6a4a32 #c8a682 #e9e4da
Common Nighthawk|Chordeiles minor|fg|w|3|g|2|56|Wl:1|swift|#6a5e52 #c8b8a2 #f2efe8
Gray Catbird|Dumetella carolinensis|fg|wb|3|c|3|28|td|song|#6a6e72 #7a7e82 #1b1b1b
Brown Thrasher|Toxostoma rufum|f|wb|3|c|3|29|gs:b|song|#a2562e #f0e4cc #3a2a1e
Northern Mockingbird|Mimus polyglottos|fg|wb|5|c|3|33|rp|song|#8f969c #ece9e2 #1b1b1b
Rose-breasted Grosbeak|Pheucticus ludovicianus|f|sb|5|c|3|32|Wg:s:1|song|#1b1b1b #f3f1ec #d33a4a
Evening Grosbeak|Coccothraustes vespertinus|f|ss|5|c|3|33|gf:s|song|#a88a2a #e2c33a #1b1b1b
Red Crossbill|Loxia curvirostra|f|s|6|c|3|27|gf:s|song|#c1442e #c1442e #5a3a2a
Pine Siskin|Spinus pinus|f|s|3|c|3|22|ag:s|song|#8a7a5e #e9e1cf #e8c43a
Steller's Jay|Cyanocitta stelleri|f|sb|5|c|2|45|cs:s|crest|#1f3a72 #2b4e8a #1b1b1b
Clark's Nutcracker|Nucifraga columbiana|f|ss|5|c|2|60|cs:s|corvid|#9a9c9e #a2a4a6 #1b1b1b
Band-tailed Pigeon|Patagioenas fasciata|f|sb|4|p|3|66|dr:1|dove|#8f8aa0 #b49aa6 #f0c03a
Spotted Owl|Strix occidentalis|f|m|4|v|1|107|pd:m|owl|#6a5440 #d8c8b0 #3a2a1e
Northern Goshawk|Accipiter gentilis|f|mm|5|p|2|105|pl:75|raptor|#5a6670 #dde2e6 #c43a2a
`;

const EUROPE = `
European Robin|Erithacus rubecula|fg|w|1|c|4|21|Tg:w|song|#7a6a50 #e06a2e #eae2d4
Eurasian Blue Tit|Cyanistes caeruleus|f|ws|2|v|5|19|Pg:s|song|#3a7ac4 #f2d33a #f2efe8
Great Tit|Parus major|f|ws|2|v|5|24|Tc:s|song|#5a7a4a #f0cf3a #1b1b1b
Eurasian Jay|Garrulus glandarius|f|sb|3|c|2|54|Tc:s|crest|#c49a86 #d8b8a6 #3a6ac4
Common Chaffinch|Fringilla coelebs|fg|s|2|c|4|26|Td|song|#7a8a9a #d48a6a #f2efe8
European Goldfinch|Carduelis carduelis|g|ss|3|c|4|24|Tg:s|song|#a68a6a #f2efe8 #d0322a
Eurasian Bullfinch|Pyrrhula pyrrhula|f|sb|4|c|3|26|Pf:f:s|song|#6a6e72 #e2623a #1b1b1b
Common Blackbird|Turdus merula|fg|wb|2|c|4|36|Td|song|#151515 #1b1b1b #e8a02a
Song Thrush|Turdus philomelos|fg|wb|3|c|3|34|gs:w|song|#8a6a4a #f1e6cf #3a2a1e
Eurasian Wren|Troglodytes troglodytes|fw|w|2|v|5|15|Tl|song|#8a5a3a #b8865a #3a2a1e
Common Nightingale|Luscinia megarhynchos|f|w|4|c|2|23|Tk|song|#8a6a4a #e9dcc4 #a2562e
Eurasian Hoopoe|Upupa epops|g|ww|5|v|2|45|Tk|crest|#d89a62 #e0aa7a #1b1b1b
European Bee-eater|Merops apiaster|g|ww|5|v|2|44|tf:w|kingf|#c0723a #3aa6b8 #f0d33a
Common Kingfisher|Alcedo atthis|w|f|5|v|3|25|Tc:f|kingf|#2a8ab0 #e2742e #f2efe8
Grey Heron|Ardea cinerea|w|ff|5|p|2|175|pl:75|heron|#9aa2aa #e9ecee #1b1b1b
White Stork|Ciconia ciconia|gw|wf|6|p|3|200|Yl:p|heron|#f4f2ee #f4f2ee #d2422e
Eurasian Spoonbill|Platalea leucorodia|w|wf|5|p|2|120|Td|wader|#f6f5f0 #f6f5f0 #1b1b1b
Great Crested Grebe|Podiceps cristatus|w|f|4|p|3|85|Tc:f|duck|#6a5444 #f2efe8 #c46a2a
Mute Swan|Cygnus olor|w|sss|9|g|2|230|ad|duck|#f6f5f0 #f6f5f0 #e2742e
Eurasian Coot|Fulica atra|w|s|2|p|5|75|lt|duck|#1b1b1b #222 #f6f5f0
Common Moorhen|Gallinula chloropus|w|ws|2|p|5|55|Tl|duck|#2e3238 #3a3e44 #d22a2a
Northern Lapwing|Vanellus vanellus|g|w|4|g|3|85|Pe:g|plover|#2a5a46 #f6f5f0 #1b1b1b
Eurasian Curlew|Numenius arquata|gw|w|6|g|2|95|gs:w|wader|#9a8466 #e6d9c2 #4a3a2a
Common Redshank|Tringa totanus|w|w|3|g|3|62|Td|wader|#8a7e6a #ece6da #e0442e
Pied Avocet|Recurvirostra avosetta|w|w|5|g|2|80|Tl|wader|#f6f5f0 #f6f5f0 #1b1b1b
Eurasian Oystercatcher|Haematopus ostralegus|w|ww|5|g|2|85|Tc:w|plover|#1b1b1b #f6f5f0 #e2582a
Black-headed Gull|Chroicocephalus ridibundus|w|*|3|g|2|100|Tg:f|sea|#c9d1d8 #f6f5f0 #4a3a2a
Common Tern|Sterna hirundo|w|f|4|g|2|80|Tc:f|sea|#c9d1d8 #f6f5f0 #1b1b1b
Atlantic Puffin|Fratercula arctica|w|ff|8|v|1|55|Yk:2|sea|#1b1b1b #f6f5f0 #e2582a
Northern Gannet|Morus bassanus|w|ff|6|p|1|170|pd:f|sea|#f6f5f0 #f6f5f0 #e8c47a
Common Eider|Somateria mollissima|w|ww|5|g|3|95|Yc:w:2|duck|#f2efe8 #1b1b1b #6ab07a
Eurasian Wigeon|Mareca penelope|w|s|2|g|4|80|dr:1|duck|#a2563a #c9c2b8 #f0d07a
Common Shelduck|Tadorna tadorna|w|ww|4|v|4|110|Tl|duck|#f6f5f0 #c46a2e #1e5a3a
Barn Owl|Tyto alba|fg|mm|5|v|3|90|Yc:m:2|owl|#d8a86a #f6f2ea #e6c28a
Tawny Owl|Strix aluco|f|m|4|v|2|99|Tc:m|owl|#8a5a36 #d8b48a #3a2a1e
Little Owl|Athene noctua|fg|wm|4|v|3|56|Tc:w|owl|#7a6450 #e6d8c2 #f0d07a
Eurasian Eagle-Owl|Bubo bubo|f|mmm|9|v|1|170|Yc:m:3|owl|#8a6a44 #d0a870 #3a2a1e
Red Kite|Milvus milvus|fg|m|5|p|2|165|pl:75|raptor|#a6522e #c87a4e #d8dce0
Common Buzzard|Buteo buteo|fg|mm|5|p|2|120|Tc:m|raptor|#6a4e36 #e2d2b8 #8a6a4a
Common Kestrel|Falco tinnunculus|g|wm|4|v|3|75|pd:m|raptor|#b0663a #efe1cf #7a8a9a
Peregrine Falcon|Falco peregrinus|g|mm|6|p|2|105|pl:100|raptor|#4a5662 #f1ece2 #1b1b1b
Golden Eagle|Aquila chrysaetos|g|mmm|8|p|1|210|Yk:3|raptor|#5a3e28 #6a4a30 #d8a64a
Western Marsh Harrier|Circus aeruginosus|w|mm|5|g|2|125|pl:75|raptor|#7a5a3e #d8c4a2 #a8b0b8
Common Cuckoo|Cuculus canorus|fg|w|3|*|0|60|Pe:c|raptor|#8a9096 #f2efe8 #e8c43a
Eurasian Collared Dove|Streptopelia decaocto|g|s|2|p|3|50|Tg:s|dove|#c9b8a6 #e2d6c8 #1b1b1b
Common Wood Pigeon|Columba palumbus|fg|sb|3|p|2|78|Td|dove|#8f96a6 #c4a6a6 #f2efe8
Common Swift|Apus apus|g|w|2|v|2|42|td|swift|#2a2826 #3a3834 #e2ddd2
Barn Swallow (Eurasian)|Hirundo rustica rustica|gw|w|1|c|4|33|Td|swift|#24427a #e9dcc4 #b04a2e
Sky Lark|Alauda arvensis|g|ws|3|g|4|33|Tl|crest|#9a8466 #e6d9c2 #4a3a2a
Corn Bunting|Emberiza calandra|g|s|3|g|3|28|Tg:s|song|#9a8a6a #e9e1cf #4a3a2a
Yellowhammer|Emberiza citrinella|g|ws|3|g|3|27|Tk|song|#c89a3a #f0d33a #7a5a3a
Eurasian Magpie|Pica pica|fg|*|3|p|3|56|Tc:*|corvid|#151515 #f6f5f0 #2a5a8a
Western Jackdaw|Coloeus monedula|fg|ws|2|v|4|67|Tg:w|corvid|#2a2c30 #4a4c52 #c9cdd2
Rook|Corvus frugilegus|g|ws|3|p|3|90|ad|corvid|#151515 #1b1b1b #d8d2c8
Common Starling|Sturnus vulgaris|fg|wb|2|v|4|40|Td|song|#2a2c3a #3a3e52 #e8c43a
Great Spotted Woodpecker|Dendrocopos major|f|ws|4|v|3|40|Tc:s|wood|#1b1b1b #f2efe8 #d0322a
Eurasian Treecreeper|Certhia familiaris|f|w|2|v|4|19|Tl|song|#8a6a4a #f2efe8 #3a2a1e
`;

const OCEANIA = `
Superb Fairywren|Malurus cyaneus|fg|w|3|c|3|17|gs:n|song|#3a8ad0 #f1ece2 #1b2a4a
Rainbow Lorikeet|Trichoglossus moluccanus|f|nb|4|v|2|30|ag:n|parrot|#2c8a4a #e2582a #2a4ac4
Galah|Eolophus roseicapilla|g|ss|4|v|3|35|gf:s|parrot|#a8a6ae #e47a92 #f1c4cf
Sulphur-crested Cockatoo|Cacatua galerita|f|ssb|6|v|2|50|Yc:s:2|parrot|#f6f5f0 #f6f5f0 #f0d03a
Crimson Rosella|Platycercus elegans|f|sn|4|v|3|36|Pf:f:n|parrot|#c2262a #2a5ac4 #1b1b1b
Budgerigar|Melopsittacus undulatus|g|s|1|v|4|18|ag:s|parrot|#6ab83a #f0e03a #2a5ac4
Eclectus Parrot|Eclectus roratus|f|bn|5|v|2|42|gs:b|parrot|#3aa84a #3aa84a #e2582a
Kea|Nestor notabilis|f|w*|6|v|2|48|ef|parrot|#6a7a3e #8a8a4a #e2582a
Kākāpō|Strigops habroptila|f|sbn|8|g|1|60|Yl:g|parrot|#6a8a3a #b8b46a #3a2a1e
Laughing Kookaburra|Dacelo novaeguineae|f|wm|5|v|2|45|cs:m|kingf|#8a6a4a #efe6d8 #3a6a9a
Sacred Kingfisher|Todiramphus sanctus|fw|wf|4|v|3|21|gf:f|kingf|#2a7a8a #efe6d8 #e8b07a
Tūī|Prosthemadera novaeseelandiae|f|nb|5|c|2|30|rp|song|#1e2a3a #2a3a4a #f6f5f0
New Holland Honeyeater|Phylidonyris novaehollandiae|f|n|3|c|2|18|gs:n|song|#1b1b1b #f6f5f0 #f0d03a
Noisy Miner|Manorina melanocephala|fg|nw|2|c|3|26|ad|song|#9a9a96 #e2ded6 #e8c43a
Eastern Spinebill|Acanthorhynchus tenuirostris|f|n|4|c|2|15|Wa:n|humm|#3a4a5a #b8663a #f6f5f0
Red Wattlebird|Anthochaera carunculata|f|nb|4|c|2|35|Pg:n|song|#8a7a6a #d8c8b0 #c23a2a
Silvereye|Zosterops lateralis|fg|wn|2|c|3|12|td|song|#8a9a3a #c9c2b8 #f6f5f0
Willie Wagtail|Rhipidura leucophrys|fgw|w|3|c|3|20|gf:w|song|#1b1b1b #f6f5f0 #1b1b1b
Grey Fantail|Rhipidura albiscapa|f|w|2|c|3|16|td|song|#6a6e72 #e6dcc8 #f6f5f0
Australian Magpie|Gymnorhina tibicen|g|wm|4|p|3|80|Pp:w|corvid|#151515 #f6f5f0 #1b1b1b
Pied Currawong|Strepera graculina|f|wb|4|p|3|80|cs:b|corvid|#151515 #1b1b1b #f0d03a
Australian Raven|Corvus coronoides|fg|**|5|p|2|100|ef|corvid|#0f0f12 #15151a #f6f5f0
Superb Lyrebird|Menura novaehollandiae|f|ww|7|g|1|85|rp|game|#6a4e3a #8a6a4a #3a2a1e
Satin Bowerbird|Ptilonorhynchus violaceus|f|bb|5|g|2|60|Yk:2|song|#1a1e3a #232850 #3a7ac4
Emu|Dromaius novaehollandiae|g|sb*|7|g|3|190|ag:s|ratite|#5a4a3a #6a5a48 #3a6a8a
Southern Cassowary|Casuarius casuarius|f|bbb|9|g|2|200|gs:b|ratite|#151515 #1b1b1b #2a6ac4
North Island Brown Kiwi|Apteryx mantelli|f|ww|5|g|1|60|Yl:g|ratite|#7a5a3e #8a6a4a #e2ddd2
Malleefowl|Leipoa ocellata|g|sb|6|g|5|60|Yl:g|game|#9a8a7a #c9b8a2 #3a2a1e
Australian Brush-turkey|Alectura lathami|f|*|4|g|4|80|Wl:2|game|#1b1b1b #222 #e2402a
Brolga|Antigone rubicunda|gw|ss|6|g|2|230|Yl:g|heron|#a6a8aa #c9cbcc #d2422e
Black Swan|Cygnus atratus|w|ss|6|g|3|170|dr:1|duck|#151515 #1b1b1b #d2322a
Australian Pelican|Pelecanus conspicillatus|w|fff|7|g|2|250|pd:f|pelican|#f6f5f0 #1b1b1b #f0c4a6
Little Penguin|Eudyptula minor|w|ff|5|v|2|40|Yc:f:2|penguin|#3a5a7a #f6f5f0 #1b1b1b
Yellow-eyed Penguin|Megadyptes antipodes|w|ff|6|g|2|70|Tc:f|penguin|#4a5e6a #f6f5f0 #f0d03a
Australasian Gannet|Morus serrator|w|ff|5|p|1|180|pd:f|sea|#f6f5f0 #f6f5f0 #e8c47a
Silver Gull|Chroicocephalus novaehollandiae|w|*|2|g|3|94|td|sea|#c9d1d8 #f6f5f0 #d2322a
Pied Oystercatcher|Haematopus longirostris|w|w|4|g|2|85|gs:w|plover|#1b1b1b #f6f5f0 #e2582a
Masked Lapwing|Vanellus miles|gw|w|3|g|3|80|Pe:g|plover|#a89a82 #f6f5f0 #f0d03a
Royal Spoonbill|Platalea regia|w|wf|5|p|2|120|Wb|wader|#f6f5f0 #f6f5f0 #1b1b1b
Australian White Ibis|Threskiornis molucca|gw|w*|4|p|2|115|gs:w|wader|#f2efe8 #f2efe8 #1b1b1b
Pūkeko|Porphyrio melanotus|w|sw|3|p|4|85|Wl:1|duck|#2a4a8a #1e2a5a #d2322a
Magpie-goose|Anseranas semipalmata|w|ss|5|p|3|160|dr:2|duck|#1b1b1b #f6f5f0 #e8a06a
Wedge-tailed Eagle|Aquila audax|g|mmm|8|p|1|230|pl:100|raptor|#3a2a1e #4a3a2a #e9dcc4
Whistling Kite|Haliastur sphenurus|gw|m/f|4|p|2|130|pl:75|raptor|#a2825e #d8c4a2 #6a4e36
Nankeen Kestrel|Falco cenchroides|g|wm|4|v|3|70|pd:m|raptor|#c2804a #f2e8d8 #7a8a9a
Southern Boobook|Ninox boobook|f|wm|3|v|2|80|pd:m|owl|#6a4a32 #d8c0a0 #f0d03a
Tawny Frogmouth|Podargus strigoides|f|wm|4|p|2|90|cs:w|owl|#8a8a86 #b2aea6 #e8b03a
Kererū|Hemiphaga novaeseelandiae|f|bb|5|p|1|50|gs:b|dove|#3a6a4a #f6f5f0 #8a4a5a
Crested Pigeon|Ocyphaps lophotes|g|s|3|p|2|33|ag:s|dove|#a8a096 #c9c2b8 #e47a92
Wompoo Fruit Dove|Ptilinopus magnificus|f|b|4|p|1|45|Wa:b|dove|#4a8a3a #7a3a8a #f0d03a
Rainbow Bee-eater|Merops ornatus|g|w|5|v|3|25|tf:w|kingf|#3aa84a #f0c43a #2a5ac4
Welcome Swallow|Hirundo neoxena|gw|w|2|c|4|30|td|swift|#24427a #e2884a #f6f5f0
Fork-tailed Swift|Apus pacificus|g|w|4|*|2|45|Wd:2|swift|#2a2826 #3a3834 #e2ddd2
Zebra Finch|Taeniopygia castanotis|g|s|2|c|5|10|tf:s|song|#8a8e92 #e8c2a0 #e2582a
Gouldian Finch|Chloebia gouldiae|g|s|5|v|4|14|ln:v|song|#3aa84a #a85ac4 #f0d03a
Red-backed Fairywren|Malurus melanocephalus|g|w|3|c|3|12|Wl:1|song|#151515 #151515 #e2402a
Spotted Pardalote|Pardalotus punctatus|f|w|3|v|3|9|ln:v|song|#3a3a3a #f0d03a #e2582a
Eastern Whipbird|Psophodes olivaceus|f|w|3|c|2|28|Wd:1|crest|#4a5a2a #1b1b1b #f6f5f0
Noisy Friarbird|Philemon corniculatus|f|nb|4|c|2|34|Wa:n|song|#7a7a72 #c9c2b8 #2a2a2a
Variegated Fairywren|Malurus lamberti|g|w|3|c|3|15|la|song|#3a6ac4 #f2efe8 #a2562e
Australian Wood Duck|Chenonetta jubata|gw|s|3|v|4|50|Wl:2|duck|#8a7a6a #c9c2b8 #4a3a2a
Chestnut Teal|Anas castanea|w|ws|3|g|4|65|dr:1|duck|#2a6a4a #9a5a3a #f2efe8
Blue Duck|Hymenolaimus malacorhynchos|w|w|5|g|2|70|gs:w|duck|#6a7a8a #8a9aa8 #e8d6c8
Bar-tailed Godwit|Limosa lapponica|w|w|6|g|2|75|Wd:1|wader|#b0784a #d8b48a #3a2a1e
Red-necked Avocet|Recurvirostra novaehollandiae|w|w|5|g|2|75|gs:w|wader|#a2562e #f6f5f0 #1b1b1b
Black-winged Stilt|Himantopus leucocephalus|w|wf|4|g|3|75|Pe:g|wader|#1b1b1b #f6f5f0 #e47a8a
Takahē|Porphyrio hochstetteri|g|ss|8|g|1|90|Yl:g|game|#2a5ac4 #3a8a6a #d2322a
`;

const RX = (txt, set) => txt.trim().split("\n").map((line, i) => {
  const [name, latin, hab, cost, pts, nest, eggs, len, power, art, cols] = line.split("|");
  const alt = cost.includes("/");
  return { id: `${set}${i + 1}`, set, name, latin, hab: [...hab].map((h) => ({ f: "forest", g: "grassland", w: "wetland" })[h]),
    cost: alt ? cost.split("/") : [...cost], alt, pts: +pts, nest: { c: "cup", v: "cavity", g: "ground", p: "platform", "*": "any" }[nest], eggs: +eggs, len: +len,
    power: power || null, art, cols: cols.split(" ") };
});
export const BIRDS = [...RX(BASE, "b"), ...RX(EUROPE, "e"), ...RX(OCEANIA, "o")];
export const BIRD = Object.fromEntries(BIRDS.map((b) => [b.id, b]));
