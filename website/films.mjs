import {escapeHTML as esc, LANGUAGE_NAMES} from './i18n.mjs';

export function renderFilms({language, video, poster, translate}) {
  const local = (nl, en, de) => ({nl,en,de})[language];
  const t = text => esc(translate(text,language));
  const stamp = seconds => Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  const media = name => '/assets/website/'+name+'?v='+video.cacheVersion;
  function film(short) {
    const name=short?'planning-delen':'product-demo';
    const id=short?'planning-delen':'bouwprojecten';
    const player=short?'sharing-video':'product-video';
    const title=short?local('Deel uw planning met bouwpartners','Share your schedule with partners','Terminplan mit Baupartnern teilen')
      :t('Vijf bouwprojecten');
    const description=short?local('Bram nodigt installateur Iris uit. Wat gebeurt er met de dekvloer als zij de vloerverwarming pas op maandag kan leggen?',
      'Bram invites Iris to the project. What happens to the floor screed if she can only install the underfloor heating on Monday?',
      'Bram lädt Installateurin Iris ein. Was passiert mit dem Estrich, wenn sie die Fußbodenheizung erst am Montag verlegen kann?')
      :local('De kozijnen komen twee dagen later. Volg de nieuwe afspraken van de timmerploeg tot aan de oplevering van Parkzicht.',
      'The window frames are two days late. Follow the revised schedule from the carpentry crew to the handover of Parkzicht.',
      'Die Fensterrahmen kommen zwei Tage später. Verfolgen Sie den neuen Zeitplan von den Tischlerarbeiten bis zur Übergabe von Parkzicht.');
    const src=media(name+'.mp4');
    const tracks=['nl','en','de'].map(l=>'<track kind="captions" src="'+media(name+(l==='nl'?'':'.'+l)+'.vtt')+'" srclang="'+l+'" label="'+LANGUAGE_NAMES[l]+'"'+(l===language?' default':'')+'>').join('');
    return `<article id="${id}" class="cws-film" aria-labelledby="${id}-title">
      <video id="${player}" controls preload="metadata" playsinline poster="${short?media('planning-delen.jpg'):poster}" width="1280" height="720" aria-label="${short?title:t('CWS Planning productintroductie met geluid')}">
        <source src="${src}" type="video/mp4">${tracks}<a href="${src}">${t('Download de demonstratievideo')}</a>
      </video>
      <div class="film-body">
        <div class="film-heading"><h3 id="${id}-title">${title}</h3><time datetime="PT${short?video.sharingDuration:video.duration}S">${stamp(short?video.sharingDuration:video.duration)}</time></div>
        <p>${description}</p>
        <div class="film-actions"><button class="button" type="button" data-video-sound aria-controls="${player}">${t('Afspelen met geluid')}</button>
          <a href="${src}" aria-label="${local('Open','Open','Öffnen')} ${title} (MP4)">${local('Open MP4','Open MP4','MP4 öffnen')} <span aria-hidden="true">↗︎</span></a>
        </div>
        <p data-video-feedback role="status" hidden></p>
      </div>
    </article>`;
  }
  const chapters = video.scenes.map(s=>`<button class="chapter" type="button" data-seek="${s.start}" aria-controls="product-video"><time>${stamp(s.start)}</time><span>${t(s.title)}</span></button>`).join('');
  const text = video.scenes.map(s=>`<h3>${stamp(s.start)} · ${t(s.title)}</h3><p>${t(s.subtitle)}</p>`).join('');
  return `<section class="section tight demo-video-section" id="video"><div class="container">
    <div class="film-intro"><h2>${local('Samen plannen in de bouw','Planning together in construction','Gemeinsam am Bau planen')}</h2>
      <p>${local('Twee praktijkvoorbeelden met fictieve gegevens. Kijk zonder in te loggen.','Two examples using fictional data. Watch without signing in.','Zwei Praxisbeispiele mit fiktiven Daten. Ohne Anmeldung ansehen.')}</p></div>
    <div class="cws-films">${film(true)}${film(false)}</div>
    <div class="film-index"><h3>${t('Vijf bouwprojecten')} · ${local('hoofdstukken','chapters','Kapitel')}</h3>
      <div class="chapters" aria-label="${t('Videohoofdstukken')}">${chapters}</div>
    </div>
    <details class="transcript"><summary>${t('Lees de uitleg uit de video')}</summary><div class="transcript-body">${text}<p>${t('De programmaschermen tonen fictieve demogegevens, geen klantomgeving.')}</p></div></details>
  </div></section>`;
}
