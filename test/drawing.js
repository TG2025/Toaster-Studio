// Every way to draw, with odd sizes and places, to compare the two engines (see run.js).
var page = 0, t = 0;
var names = ['leaf', 'coffee', 'timer', 'mic-off', 'video', 'rocket', 'check', 'trophy', 'dice5', 'lightning', 'heart', 'cat'];
app({
  name: 'Drawing',
  key: function (n) { page = n; }, turn: function (d) { page = (page + d + 6) % 6; }, press: function () { page = 5; },
  tick: function (ms) { t += ms; },
  draw: function () {
    var i, a = t / 700;
    if (page === 0) {
      screen.fade(0, 0, 320, 240, '#1d2458', '#5a2d68');
      for (i = 0; i < 12; i++) screen.icon(names[i], 40 + (i % 4) * 78, 40 + Math.floor(i / 4) * 76, 20 + i * 6, screen.mix('#ffd166', '#ff5fa2', i / 11));
    } else if (page === 1) {
      screen.clear('#070b18');
      for (i = 0; i < 9; i++) screen.circle(20 + i * 34.3, 40 + 9.7 * Math.sin(a + i), 2 + i * 1.7, screen.mix('teal', 'orange', i / 8));
      screen.ring(70, 150, 60, 'dim', 14); screen.arc(70, 150, 60, 14, -20, 200 + 40 * Math.sin(a), 'mint', true);
      screen.arc(200, 150, 50, 50, 10, 95, 'pink'); screen.arc(200, 150, 50, 9, 120, 350, 'blue'); screen.arc(280, 150, 30, 4, 300, 420, 'red', true);
    } else if (page === 2) {
      screen.clear();
      for (i = 0; i < 12; i++) screen.line(160, 120, 160 + 150 * Math.cos(a + i * 0.52), 120 + 110 * Math.sin(a + i * 0.52), screen.mix('red', 'yellow', i / 11), 1 + i * 0.9);
      screen.tri(20.5, 20.2, 70.8, 34.1, 33.3, 88.8, 'green'); screen.tri(300, 230, 250, 190, 310, 150, 'indigo'); screen.tri(-20, 200, 60, 260, 40, 150, 'purple');
    } else if (page === 3) {
      screen.clear('dark');
      screen.box(10, 10, 141, 60, 'black', 20); screen.frame(10, 10, 141, 60, 'orange', 20, 3); screen.frame(170, 10, 140, 60, 'white', 0, 2); screen.frame(180, 20, 33, 31, 'teal', 40, 5);
      screen.fade(10, 90, 300, 90, 'purple', 'orange', 31); screen.fade(-10, 200, 60, 80, 'white', 'black', 12); screen.box(300, 200, 60, 80, 'red', 25); screen.box(100, 200, 90, 3, 'gray', 9);
    } else if (page === 4) {
      screen.fade(0, 0, 320, 240, '#0a84ff', '#04101f');
      var sizes = [12, 14, 18, 24, 32, 40, 56], y = 4;
      for (i = 0; i < sizes.length; i++) { screen.text('Ag 0' + i + ':5 &%', 160, y, sizes[i], 'white', i % 2 ? 'center' : 'left'); y += sizes[i] * 0.97; }
      screen.text('12:45', 316, 6, 72, 'yellow', 'right'); screen.text(Math.floor(t / 100), 60, 200, 96, screen.mix('white', 'black', 0.4), 'middle'); screen.text('off the edge', -30, 225, 24, 'pink');
    } else {
      screen.clear('#402010');
      screen.pixels(20, 20, 7, ['.rr.', 'rwwr', 'rwwr', '.rr.'], { r: '#f33', w: 'white' });
      screen.text(screen.width('Good morning', 24) + ' ' + screen.fit('Good morning', 200, 72) + ' ' + screen.mix('#123456', '#fedcba', 0.3), 160, 80, 18, 'white', 'middle');
      for (i = 0; i < 300; i++) screen.box((i * 37) % 320, 110 + (i * 53) % 120, 9, 9, '#' + (0x1000000 + (i * 51721) % 0xffffff).toString(16).slice(1), i % 5);
    }
  }
});
