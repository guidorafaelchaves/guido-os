(() => {
  const time = document.querySelector('.cs-time time');
  const zone = 'America/Recife';
  const hhmm = new Intl.DateTimeFormat('pt-BR', {timeZone: zone, hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const calendar = new Intl.DateTimeFormat('pt-BR',{timeZone:zone,weekday:'long',day:'numeric',month:'long',year:'numeric'});
  function tick() {
    const now = new Date();
    const clock = hhmm.format(now);
    time.textContent = clock;
    time.dateTime = clock;
    const day = document.getElementById('cs-date');
    if (!day) return;
    day.textContent = calendar.format(now);
    const hour = Number(clock.slice(0,2));
    document.getElementById('cs-greeting').textContent = hour < 5 || hour >= 18 ? 'Boa noite' : hour < 12 ? 'Bom dia' : 'Boa tarde';
  }
  tick();
  setInterval(tick, 15000);
})();