# Lichtopbrengst bij volle sterkte

De viewer gebruikt lumen per lichtbron na geschatte verliezen door glas of kap. De kolom lm geeft de som per armatuur. Bij een ander peertje of een ander armatuur kun je de verdeling aanpassen in `src/assets/items` en de groepstotalen in `src/scripts/verifyLighting.ts`.

| Armatuur | Groep | lm | Onderbouwing |
| --- | --- | ---: | --- |
| Kantoor · Annelot bruin | l | 1.500 | Losse E27-filamentlamp aangenomen, 2700 K, rondom stralend, kapverlies onbekend |
| 2 × beige plafondlamp slaapkamer Ø 35 × 7 cm | m, n | 921 per lamp | Aangenomen 2700 K, 830 lm omlaag (120°) en 91 lm omhoog (150°) |
| 1 × [JB-80-W](https://www.ledinbouwspotsleds.nl/centraaldoos-inbouwspot-230-volt-6-watt-wit-2700k-jb-80-w/) | c | 412 per spot | Productopgave 2700 K, 70° |
| 2 × [TRIO Marley](https://www.lampenlicht.nl/moderne-vierkante-spot-4-lichts-wit-marley) | p | 4.160 per armatuur | 4 × [Kobi GU10](https://www.samelight.nl/kobi-premium-led-gu10-9w-3000k-120d-1040lm-o5cm) van 1.040 lm, 3000 K, 120°. Kantelbereik, passing en lichtverlies door de kokers onbevestigd |
| 4 × [Paulmann Veluna Edge 79946](https://nl.paulmann.com/p/varifit-led-inbouwpaneel-veluna-edge-ip44-rond-200mm-17w-1500lm-3000k-wit-dimbaar/79946) | f, i, j | 1.500 per paneel | 3000 K, aan/uit. Diffuse bundel van 120° geschat. Montage in centraaldoos onbevestigd |
| [Muuto Linear 169,2 cm](https://content.muuto.com/Perfion/File.aspx?action=save&id=33141bd3-c491-4964-9bf4-7e80e703ec95) | h | 1.880 | Productopgave 3000 K, verdeeld over vijf punten. Bundel van 104° geschat |
| [Olucia Stacy](https://www.olucia.com/nl-nl/products/stacy-8719933599797) | b | 2.062,5 | Vijf G9-fittingen. Aanname per lamp 550 lm waarvan 75% door amberglas |
| 2 × woonkamerrail | d, e | 1.050 per rail | Geschat 3 × 350 lm, 64° |
| Hanglamp eetkamer | g | 1.500 | Geschat 4 × 150 lm omlaag en 5 × 180 lm rondom |
| Olucia Rodigo inloopkast en zolderoverloop | u, o | 500 per lamp | Aangenomen 2 × G9 van 250 lm, 2700 K, omhoog en omlaag |
| Wandlamp voordeur | a | 500 | Geschat 300 omlaag en 200 omhoog |
| Berging · [LEDVANCE Damp Proof Slim Eco 1500](https://ledvance.com/00_Free_To_Use/asset-13254118_dp_slim_eco_ip65gy.pdf) | q | 5.520 | 1500 × 60 × 35 mm, 42 mm met clips, 48 W, 4000 K, 110°, vijf rekenpunten, aan/uit |
| Badkamerspiegel | k | 450 | Geschatte indirecte bijdrage op 3000 K, verdeeld over drie punten |
| Vloerlamp woonkamer | amber | 900 | Geschat 5 × 180 lm door amberglas |
| Allan slaapkamer | allan | 500 | Geschat 260 omlaag en 240 rondom door de kap |
| 8 × tuinpad | garden | 120 per lamp | Geschatte lage oriëntatieverlichting |
| Tuinlantaarn | lantern | 80 | Geschatte ledkaars |

## Interpretatie

Voor een spot benadert een cosinusmacht de bundel met halve intensiteit aan de opgegeven bundelrand. De integraal over de halve bol levert de ingevoerde lumen. Rondstralers verdelen hun licht over de hele bol. Het directe licht neemt af met het kwadraat van de afstand. De viewer verzacht het effect vlak bij de bron en laat het licht geleidelijk uitdoven aan de rand van het rekengebied. Alle lampen delen dezelfde belichting van 56 candela per modele­enheid, gekozen om de bestaande JB-80-W als referentie te behouden.

De controle berekent afzonderlijk de directe verlichtingssterkte op een horizontaal vlak zonder obstakels, daglicht of reflecties. Bij de huidige plaatsing levert de Annelot circa 42 lux recht eronder op 80 cm hoogte. Op het eiland (97 cm hoog) levert de Muuto circa 640 lux in het midden en 220 lux op 1,10 m van het midden langs de lengteas. Dit zijn lokale schattingen. De werkelijke lichtverdeling van de diffuser, kappen, reflecties en de schermweergave zijn onzeker. Voor nauwkeuriger waarden zijn lichtverdelingsbestanden van de fabrikant of metingen na plaatsing nodig.
