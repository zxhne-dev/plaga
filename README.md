# Plaga — Labirynt nocy

Otwórz index.html w przeglądarce z WebGL. Gra działa offline. Three.js r160 i jego licencja znajdują się w vendor.

Celem jest dotarcie do bramy. Gra nie pokazuje kierunku ani granic stref ochronnych. Niebieski pył z kroków świeci mocniej podczas biegu. Tropiciel wciąga wyczuty ślad do nozdrzy. Tropiciel może zgasić pochodnię po 2,6 s. Latarnia pozostaje bezpieczna do końca próby. Po przegranej zaczynasz od początku.

- WASD porusza postacią względem kamery. Shift przyspiesza. Przytrzymaj C, żeby kucnąć. W kucki nie zostawiasz nowego pyłu. Tropiciel nadal może cię wyczuć z 5 m w poziomie, również podczas bezruchu.
- Mysz i cztery strzałki obracają kamerę. Kółko reguluje odległość. Bez przechwytywania kursora przeciągnij myszą. Przy bardzo bliskiej przeszkodzie kamera przechodzi na widok znad ramion z ukrytym modelem gracza.
- Esc wstrzymuje, Enter rozpoczyna lub wznawia próbę, M wycisza dźwięk.
- Na ekranie zwycięstwa lub przegranej Enter rozpoczyna nową próbę.

## Pliki gry

- maze.js zawiera układ labiryntu i rozszerza AI o gaszenie pochodni. Pole mapy ma bok 4 m. Mury wraz z gzymsami mają 3 m wysokości, a nad korytarzami widać otwarte niebo.
- world.js tworzy geometrię, oświetlenie, zachmurzenie i bramę. ornament.js rozmieszcza detale architektury, roślinność, kamyki i opadłe liście.
- game.js obsługuje sterowanie i przebieg próby. camera.js odpowiada za obrót, odległość i unikanie przeszkód.
- sound.js syntetyzuje 23 próbki lokalnie, a następnie miksuje dźwięk stereo z odbiciami.
- player.js skaluje model assets/crab/Krab.glb do 1,67 m od podeszew do czubka włosów w pozycji wyprostowanej i animuje jego 37 segmentów.
- crab.js odczytuje nieskompresowany GLB z serwera HTTP.
- Testy modułów uruchom poleceniem node --test.

## Grafika

Gra korzysta z lokalnej biblioteki Three.js i shaderów GLSL. Pełny zakres jasności wymaga WebGL 2 z rozszerzeniem `EXT_color_buffer_float`. Na pozostałych urządzeniach gra używa buforów 8-bitowych. Przy braku tekstury głębi pozostają mapy okluzji materiałów i mgła odległościowa.

- `stone.js` generuje z szumu okresowego bezszwowe tekstury murów i posadzki. Materiały PBR mają mapę koloru w sRGB, mapę normalnych oraz liniową mapę z okluzją otoczenia w kanale R i chropowatością w G.
- `world.js` łączy światło nieba z kierunkowym światłem księżyca i światłami lamp. Miękkie cienie PCF uwzględniają ruch obu postaci. Kamera główna i kamera odbić korzystają z tych samych map cieni.
- `water.js` rysuje odbicia planarne w kałużach. Ruch fal zmienia odbicia i wzory załamywanego światła na mokrych kamieniach. Kroki wywołują fale niezależnie od śladu wykrywanego przez tropiciela.
- `crab.js` i `nose.js` rozświetlają krawędzie postaci zgodnie z efektem Fresnela. Skóra tropiciela ma przybliżony model rozpraszania podpowierzchniowego zależny od kierunku i barwy światła.
- `illustration.js` oblicza okluzję w przestrzeni ekranu (SSAO) oraz mgłę objętościową w połowie szerokości i wysokości obrazu. Poświata jasnych obiektów (bloom) powstaje w pięciu skalach. Na końcu Three.js stosuje ACES Filmic i konwersję do sRGB.

# Plaga — AI tropiciela

Otwórz lab.html w przeglądarce. Nie są potrzebne serwer, instalacja ani internet.
Kliknij mapę lub użyj WASD. Shift przyspiesza, C spowalnia. Spacja zatrzymuje czas.
Po pauzie można przeskakiwać o 0,1 s. R rozpoczyna próbę od nowa.

## Integracja

Wczytaj src/logic/hunter.js jako zwykły skrypt przed kodem gry. Pliki lab.js i lab.html są wyłącznie poligonem.
Poniższy przykład pokazuje podłączenie do pętli symulacji w przeglądarce.

~~~js
const grid = new TrailAI.Grid([
  "##########",
  "#......++#",
  "#..##..++#",
  "#........#",
  "##########"
]);
const hunter = new TrailAI.Hunter({
  grid,
  spawn: {x: 1.5, y: 1.5},
  patrol: [{x: 6.5, y: 1.5}, {x: 1.5, y: 3.5}],
  config: {inhaleRadius: 6, chaseSpeed: 4.7}
});
function simulate(dtSeconds, player) {
  const state = hunter.update(dtSeconds, {x: player.x, y: player.y});
  return {x: hunter.pos.x, y: hunter.pos.y, state, inhale: hunter.inhale};
}
~~~

- Jedna jednostka odpowiada jednemu polu. Oś Y rośnie w dół. Środek pola (0,0) to (0.5,0.5). W grze 3D można rzutować X/Z na X/Y dla jednego piętra.
- Kropka oznacza podłoże, # ścianę, + bezpieczne światło. Poza mapą jest ściana. Światło blokuje sygnał i trasę tropiciela.
- Gra odpowiada za ruch i kolizje gracza. Przekazuj poprawne pozycje po ruchu. Przy teleportacji lub restarcie utwórz nową instancję. Po powrocie z pauzy pomiń czas pauzy.
- Parametry w TrailAI.defaults podano w sekundach, jednostkach mapy i jednostkach na sekundę. Przekazuj zmiany w config przy tworzeniu instancji. Domyślna prędkość sprintu to 4, chodu 2.35, skradania 0.78.
- AI odbiera lokalnie ślady ruchu. Na końcu wdechu może wykryć także bezruch w zasięgu bez przeszkód. Po utracie sygnału szuka wokół ostatniego tropu. Odwrót następuje po dojściu do końca tropu przy świetle. Stan caught zatrzymuje AI do resetu.
- Do wizualizacji służą hunter.trail, hunter.strength(point), hunter.events, hunter.memory, hunter.path i hunter.confidence. Traktuj je jako dane tylko do odczytu.
- Obecny model zakłada statyczną siatkę, punktowe postacie i jednego gracza. Nawigacja BFS jest przeznaczona do małych obszarów. Dla dużych poziomów warto profilować wyszukiwanie tras. Nie ma jeszcze reżysera spotkań ani skryptów fabularnych.

Testy logiki uruchamia polecenie node --test hunter.test.js w Node.js 24.


## Modele ze studia i przegrana

- Po złapaniu gracza rozpoczyna się trwająca 2,65 s animacja. Esc lub Enter pomija animację. Enter na ekranie przegranej uruchamia kolejną próbę.
- Dane modeli i parametry materiałów z Blendera znajdują się w `assets/studio-data.js`.
- `studio.js` odtwarza detale i część węzłów materiałowych w Three.js. `stone.js` stosuje kolory i chropowatość murów oraz bruku z Blendera. `nose.js` steruje dłonią, `camera.js` wybiera kadr przy przegranej, a `finish.js` łączy ruch postaci z symulacją kropli i cienkiej warstwy cieczy.
- Testy uruchom poleceniem `node --test`.
