import { lazy, Suspense, useEffect, useRef, useState, type MouseEvent } from 'react';
import { copy } from '../copy';
import { designCopy } from '../designCopy';
import type { AccessCredential, Invitation, Locale } from '../types';
import { localized } from '../types';
import { crownePlazaLogo } from '../venueLogo';
import { mapUrl } from '../venue';
import { wazeUrl } from '../directions';
import { departureStatus, eventWindow, seatForEvent } from '../departure';
import { galleryUrl, weddingDay } from '../weddingDay';
import { useMinuteClock } from '../useMinuteClock';
import { dockCopy } from '../dockCopy';
import { ExperienceBoundary } from './ExperienceBoundary';
import { experienceCopy } from '../experienceCopy';
import { readRsvpDraftState, readRsvpReceipt } from '../storage';
import { useLowDataMode } from '../useLowDataMode';
import { gsap, ScrollTrigger, SplitText } from '../motion/gsap';
import { useGsapScene } from '../motion/useGsapScene';
import { pauseMusic } from '../music';
import { preloadForReplay } from '../preload';
import { cruiseArt, goldenArrivalVideo, sceneAssets } from '../sceneAssets';
import { fastConnection, motionLayersAllowed } from '../filmStrip';
import { LivingLoop } from './LivingLoop';
import { Envelope } from './Envelope';
import { ArrowDownIcon, ArrowUpRightIcon } from './Icons';
import { BoardingDock } from './BoardingDock';
import { DepartureBoard } from './DepartureBoard';
import { TodayPanel } from './TodayPanel';
import { FamilyContacts } from './FamilyContacts';
import { GuestInfo } from './GuestInfo';
import { ReturningSummary } from './ReturningSummary';
import { hostsFor } from '../hosts';
import { markOpened } from '../unopenedInvitation';
import { contactGreeting, contactsForEvents, familyContacts, whatsAppUrl } from '../familyContacts';
import { LanguageToggle } from './LanguageToggle';
import { MusicToggle } from './MusicToggle';
import { OurStory } from './OurStory';
import { RsvpForm } from './RsvpForm';
import { VenueMap } from './VenueMap';
import '../experience.css';

const Journey = lazy(() => import('./Journey').then((module) => ({ default: module.Journey })));

type InvitationExperienceProps = {
  invitation: Invitation;
  accessCredential: AccessCredential;
  fingerprint: string;
  locale: Locale;
  reducedMotion: boolean;
  returning?: boolean;
  entryMode?: 'journey' | 'fast-track';
  onBack: () => void;
  onReplay?: () => void;
  onForget?: () => void;
  onClearDevice?: () => void;
  onToggleLocale: () => void;
};

function dateParts(label: string) {
  const [weekday, dated = ''] = label.split(/,\s*/, 2);
  const [day = '', ...monthAndYear] = dated.split(/\s+/);
  return { weekday, day, monthAndYear: monthAndYear.join(' ') };
}

export default function InvitationExperience({
  invitation,
  accessCredential,
  fingerprint,
  locale,
  reducedMotion,
  returning = false,
  entryMode = 'journey',
  onBack,
  onReplay,
  onForget,
  onClearDevice,
  onToggleLocale,
}: InvitationExperienceProps) {
  const t = copy[locale];
  const words = experienceCopy[locale];
  const design = designCopy[locale];
  const dock = dockCopy[locale];
  const lowData = useLowDataMode();
  const motion = !reducedMotion && !lowData && typeof IntersectionObserver === 'function';
  const [receipt, setReceipt] = useState(() => readRsvpReceipt(fingerprint, invitation.events.map((event) => event.id)));
  const now = useMinuteClock();
  const today = weddingDay(invitation.events, now);
  const landed = departureStatus(invitation.events, now).phase === 'landed';
  const dockStage = today ? 'day' : landed ? 'after' : 'invite';
  const showSummary = entryMode === 'fast-track' && !today && !landed;
  const gallery = galleryUrl();
  const hosts = hostsFor(invitation.events);
  const contacts = contactsForEvents(familyContacts(), invitation.events);
  const todayContact = today ? contacts.find((contact) => contact.day === today.event.id) : undefined;
  const attendingEvents = invitation.events.filter((event) => receipt?.responses.some((answer) => answer.eventId === event.id && answer.attendance === 'attending'));
  const declinedAll = !!receipt && !attendingEvents.length;
  const [addressCopied, setAddressCopied] = useState(false);
  const experienceRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const cruiseRef = useRef<HTMLDivElement>(null);
  // Returning guests land on the itinerary with stills only; the cruise comes alive after the journey.
  const [quickNetwork] = useState(() => fastConnection());
  const cruiseLoop = motion && quickNetwork && entryMode === 'journey';
  const [arrivalAllowed] = useState(() => motion && motionLayersAllowed());
  const arrivalLoop = arrivalAllowed && entryMode === 'journey';
  const navigatedRef = useRef(false);
  const sectionFocusFrameRef = useRef(0);
  const copiedTimerRef = useRef(0);
  const base = import.meta.env.BASE_URL;

  useEffect(() => () => {
    window.cancelAnimationFrame(sectionFocusFrameRef.current);
    window.clearTimeout(copiedTimerRef.current);
  }, []);

  useEffect(() => {
    const root = experienceRef.current;
    const navigation = root?.querySelector<HTMLElement>('.experience-nav');
    if (!root || !navigation) return;
    const measure = () => root.style.setProperty('--controls-clearance', `${Math.ceil(navigation.getBoundingClientRect().bottom + 20)}px`);
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(navigation);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  // Music steps aside when the guest reaches the RSVP form.
  useEffect(() => {
    const rsvp = experienceRef.current?.querySelector('#rsvp');
    if (!rsvp) return undefined;
    const trigger = ScrollTrigger.create({ trigger: rsvp, start: 'top 70%', onEnter: () => pauseMusic(900) });
    return () => trigger.kill();
  }, []);

  // The monogram steps aside once the guest starts scrolling, for everyone: it must not
  // sit on the words for guests who asked for less motion or are saving data.
  useEffect(() => {
    const navigation = experienceRef.current?.querySelector('.experience-nav');
    if (!navigation) return undefined;
    const trigger = ScrollTrigger.create({
      start: 120,
      end: 99999999, // Stays on at the very bottom too; 'max' would switch off on the last pixel.
      toggleClass: { targets: navigation, className: 'experience-nav--condensed' },
    });
    return () => trigger.kill();
  }, []);

  // The invitation counts as read once the couple's names have been on screen, or when the
  // guest chose to go straight to the itinerary. Later visits then open there.
  useEffect(() => {
    const names = entryMode === 'journey' ? experienceRef.current?.querySelector('.invitation-card h1') : null;
    if (!names || typeof IntersectionObserver !== 'function') {
      markOpened();
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      markOpened();
      observer.disconnect();
    }, { threshold: 0.5 });
    observer.observe(names);
    return () => observer.disconnect();
  }, [entryMode, locale]);

  // Section reveals: one GSAP context for the whole page, reverted on unmount.
  useGsapScene(experienceRef, () => {
    const root = experienceRef.current!;
    // Formal invitation: each line rises through a mask.
    gsap.utils.toArray<HTMLElement>('[data-reveal-lines]', root).forEach((element) => {
      const split = SplitText.create(element, { type: 'lines', mask: 'lines', linesClass: 'reveal-line' });
      gsap.from(split.lines, {
        yPercent: 105, duration: 1, stagger: 0.08,
        scrollTrigger: { trigger: element, start: 'top 88%', once: true },
      });
    });
    const names = root.querySelector<HTMLElement>('.invitation-card h1');
    if (names) {
      const split = SplitText.create(names, { type: 'chars', charsClass: 'name-char' });
      gsap.from(split.chars, {
        yPercent: 60, rotationX: -90, opacity: 0, transformOrigin: '50% 100%', duration: 1.1, stagger: 0.035,
        scrollTrigger: { trigger: names, start: 'top 85%', once: true },
      });
    }
    gsap.utils.toArray<HTMLElement>('[data-reveal]', root).forEach((element) => {
      gsap.from(element, { y: 40, opacity: 0, duration: 1, scrollTrigger: { trigger: element, start: 'top 90%', once: true } });
    });

    // Departures board: heading letters flip in like split-flap cards.
    const heading = root.querySelector<HTMLElement>('#itinerary-title');
    if (heading) {
      const split = SplitText.create(heading, { type: 'chars', charsClass: 'flap-char' });
      gsap.from(split.chars, {
        rotationX: -100, opacity: 0, transformOrigin: '50% 50% -12px', duration: 0.8, stagger: 0.035, ease: 'expo.out',
        scrollTrigger: { trigger: heading, start: 'top 88%', once: true },
      });
    }
    // The cruise drifts a little against the page, so the aircraft feels far away.
    const cruise = root.querySelector('.itinerary-cruise');
    if (cruise) {
      gsap.fromTo(cruise.querySelectorAll('picture, .itinerary-cruise-loop'), { yPercent: -5, scale: 1.1 }, { yPercent: 5, scale: 1.02, ease: 'none',
        scrollTrigger: { trigger: cruise, start: 'top bottom', end: 'bottom top', scrub: true } });
    }
    gsap.utils.toArray<HTMLElement>('.itinerary-card', root).forEach((card) => {
      // Each pass is laid down from its top edge. It leans away, never towards the guest,
      // so even a long pass stays inside the screen while it settles.
      gsap.from(card, { y: 70, opacity: 0, rotationX: -22, scale: 0.94, transformPerspective: 1100, transformOrigin: '50% 0%', duration: 1.2, ease: 'expo.out',
        onComplete: () => card.classList.add('is-settled'),
        scrollTrigger: { trigger: card, start: 'top 90%', once: true } });
      // Then it tips gently with the scroll, like a card held in the hand, and its band catches the light.
      const pass = card.querySelector('.itinerary-pass');
      if (pass) {
        gsap.fromTo(pass, { rotationX: 3.5, '--pass-sheen': 0 }, { rotationX: -3.5, '--pass-sheen': 1, ease: 'none', transformPerspective: 1400,
          scrollTrigger: { trigger: card, start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
      }
      // The flight plan: the route fills in and a small aircraft flies it, however many stops there are.
      const track = card.querySelector('.event-programme-track');
      if (track) {
        gsap.fromTo(track, { '--plan-progress': 0 }, { '--plan-progress': 1, ease: 'none',
          scrollTrigger: { trigger: card.querySelector('.event-programme'), start: 'top 75%', end: 'bottom 55%', scrub: true } });
      }
      card.querySelectorAll('.event-programme li').forEach((item) => {
        ScrollTrigger.create({ trigger: item, start: 'top 70%', toggleClass: { targets: item, className: 'is-lit' }, once: true });
      });
    });

    // Arrival footer: the golden sky drifts as the page settles.
    const footerSky = root.querySelector('.arrival-sky');
    if (footerSky) {
      gsap.fromTo(footerSky, { yPercent: -12, scale: 1.12 }, { yPercent: 0, scale: 1, ease: 'none',
        scrollTrigger: { trigger: '.site-footer', start: 'top bottom', end: 'bottom bottom', scrub: true } });
    }
  }, motion, [entryMode, locale]);

  const focusSection = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    navigatedRef.current = true;
    const targetHash = event.currentTarget.hash;
    window.cancelAnimationFrame(sectionFocusFrameRef.current);
    // Native fragment navigation may focus the section after the click handler.
    // Move focus to its heading once that default action has completed.
    sectionFocusFrameRef.current = window.requestAnimationFrame(() => {
      if (window.location.hash === targetHash) document.getElementById(id)?.focus({ preventScroll: true });
    });
  };

  useEffect(() => {
    navigatedRef.current = false;
    if (entryMode === 'fast-track') {
      const frame = window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
        document.getElementById('itinerary-title')?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(frame);
    }
    let settleFrame = 0;
    let settleTimer = 0;
    const resetScroll = () => {
      if (navigatedRef.current) return;
      const root = document.documentElement;
      const previousBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
      root.scrollTop = 0;
      document.body.scrollTop = 0;
      root.style.scrollBehavior = previousBehavior;
    };
    const frame = window.requestAnimationFrame(() => {
      resetScroll();
      if (!navigatedRef.current) experienceRef.current?.focus({ preventScroll: true });
      // A second frame wins over scroll anchoring when the sticky
      // journey is replaced by the shorter reduced-motion reading order.
      settleFrame = window.requestAnimationFrame(() => {
        resetScroll();
        settleTimer = window.setTimeout(() => {
          resetScroll();
          if (!navigatedRef.current) experienceRef.current?.focus();
        }, 80);
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(settleFrame);
      window.clearTimeout(settleTimer);
    };
  }, [entryMode]);

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(`${invitation.hotel}, ${t.address}`);
    } catch {
      // Older in-app browsers: select the address so it can be copied manually.
      const address = experienceRef.current?.querySelector('.travel-section address');
      const selection = window.getSelection();
      if (!address || !selection) return;
      const range = document.createRange();
      range.selectNodeContents(address);
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    setAddressCopied(true);
    window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setAddressCopied(false), 2400);
  };

  const journeyFallback = (failed = false) => (
    <section className="journey-recovery" aria-labelledby="journey-recovery-title">
      <h2 id="journey-recovery-title">{failed ? words.invitation : words.journeyLoading}</h2>
      {failed ? <p role="status">{words.journeyUnavailable}</p> : null}
      <a className="button button-secondary" href="#itinerary" onClick={(event) => focusSection(event, 'itinerary-title')}>{words.journeySkip}</a>
    </section>
  );

  return (
    <main ref={experienceRef} className={`experience experience--${entryMode} cabin-${invitation.cabinClass}`} tabIndex={-1} aria-label={t.journeyLabel}>
      <nav className="experience-nav" aria-label={t.controls}>
        <button className="experience-back" type="button" onClick={onBack} aria-label={returning && entryMode === 'journey' ? words.backToItinerary : t.back}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M19 12H6m5-5-5 5 5 5" /></svg>
          <span>{returning && entryMode === 'journey' ? words.backToItinerary : t.back}</span>
        </button>
        <span className="experience-nav-monogram" aria-hidden="true">A<span>&amp;</span>N</span>
        <span className="experience-nav-actions">
          {!lowData ? <MusicToggle locale={locale} /> : null}
          <LanguageToggle locale={locale} label={t.language} onToggle={onToggleLocale} />
        </span>
      </nav>

      {entryMode === 'journey' ? <>
      <ExperienceBoundary fallback={journeyFallback(true)}>
        <Suspense fallback={journeyFallback()}>
          <Journey invitation={invitation} locale={locale} guestName={receipt?.guestName} reducedMotion={reducedMotion} />
        </Suspense>
      </ExperienceBoundary>

      {motion ? <Envelope locale={locale} guestName={receipt?.guestName} /> : null}

      <section id="invitation" className="invitation-reveal" tabIndex={-1}>
        <div className="invitation-card" key={`invitation-${locale}`}>
          <span className="invitation-border" aria-hidden="true" />
          <img className="invitation-logo" src={`${base}monogram-a-and-n-display.webp`} alt="Aleem and Nurulain" width="160" height="110" loading="lazy" decoding="async" />
          <p className="bismillah" lang="ar" dir="rtl">{t.bismillah}</p>
          <p className="salam" data-reveal-lines>{t.salam}</p>
          {receipt?.guestName ? <p className="personal-salutation">{words.personalInvite(receipt.guestName)}</p> : null}
          <p className="formal-copy" data-reveal-lines>{hosts.length ? t.formalOpening : t.formalOpeningFamilies}</p>
          {hosts.length ? <div className="invitation-hosts">
            {hosts.map((host) => (
              <div key={host.day} data-reveal>
                <p className="invitation-hosts-role">{localized(host.role, locale)}</p>
                <p className="invitation-hosts-names"><span>{host.names[0]}</span>{host.names[1] ? <> <i>&amp;</i> <span>{host.names[1]}</span></> : null}</p>
              </div>
            ))}
          </div> : null}
          <p className="formal-copy" data-reveal-lines>{t.formalInvite}</p>
          <h1>Aleem <span>&amp;</span> Nurulain</h1>
          <div className="invitation-when" data-reveal>
            {invitation.events.map((event) => (
              <p key={event.id}><time dateTime={event.dateIso}>{localized(event.dateLabel, locale)}</time><span>{localized(event.title, locale)}, {event.time}</span></p>
            ))}
            <p className="invitation-where">{locale === 'ms' ? `${t.ballroom} ${invitation.ballroom}` : `${invitation.ballroom} ${t.ballroom}`}<span>{invitation.hotel}</span></p>
          </div>
          <p className="blessing" data-reveal-lines>{t.blessing}</p>
        </div>
      </section>

      <OurStory locale={locale} motion={motion} />
      </> : null}

      <section id="itinerary" className="itinerary-section" aria-labelledby="itinerary-title">
        {entryMode === 'fast-track' ? <div className="returning-welcome">
          <p className="returning-greeting">{receipt?.guestName ? words.welcomeName(receipt.guestName) : words.welcome}</p>
          {/* On the day itself today's gate card leads, so the summary steps aside. */}
          {showSummary ? <ReturningSummary invitation={invitation} receipt={receipt} pending={!receipt && !!readRsvpDraftState(fingerprint)?.draft.submissionState} locale={locale} /> : null}
          <button
            className="button button-text invitation-replay"
            type="button"
            onPointerDown={preloadForReplay}
            onFocus={preloadForReplay}
            onClick={onReplay ?? onBack}
          >{words.replay}</button>
        </div> : null}
        {/* The cruise: the aircraft at altitude, above the passes. Decorative, and skipped on data saver. */}
        {!lowData ? (
          <div ref={cruiseRef} className="itinerary-cruise" aria-hidden="true">
            <picture>
              <source type="image/avif" srcSet={`${base}${cruiseArt.avif}`} />
              <img src={`${base}${cruiseArt.webp}`} width={cruiseArt.width} height={cruiseArt.height} alt="" loading={entryMode === 'fast-track' ? 'eager' : 'lazy'} decoding="async" />
            </picture>
            <LivingLoop watch={cruiseRef} src={`${base}${cruiseArt.video}`} className="itinerary-cruise-loop" enabled={cruiseLoop} />
          </div>
        ) : null}
        <div className="section-heading">
          <p className="eyebrow">{localized(invitation.cabinLabel, locale)}</p>
          <h2 id="itinerary-title" tabIndex={-1} aria-describedby={showSummary ? 'returning-summary' : undefined} key={`itinerary-${locale}`}>{t.itinerary}</h2>
          <p>{t.singaporeTime}</p>
        </div>

        <DepartureBoard events={invitation.events} locale={locale} />
        <TodayPanel day={today} landed={landed} gallery={gallery} now={now} locale={locale}
          helpUrl={todayContact ? whatsAppUrl(todayContact, contactGreeting(todayContact, invitation.events, locale)) : undefined} />

        <div id="itinerary-passes" tabIndex={-1} role="group" aria-labelledby="itinerary-title" className={`itinerary-list${motion ? ' itinerary-list--motion' : ''}`}>
          {/* Days that have landed move below the ones still to come. */}
          {[...invitation.events].sort((left, right) => Number(now >= eventWindow(left).end) - Number(now >= eventWindow(right).end)).map((event) => {
            const displayDate = localized(event.dateLabel, locale);
            const date = dateParts(displayDate);
            const eventLanded = now >= eventWindow(event).end;
            const eventToday = !eventLanded && today?.event.id === event.id;
            return (
              <article className={`itinerary-card${eventToday ? ' itinerary-card--today' : ''}${eventLanded ? ' itinerary-card--landed' : ''}`} key={event.id}>
                {eventToday || eventLanded ? <span className="itinerary-status">{eventToday ? dock.todayBadge : dock.landedBadge}</span> : null}
                {/* One boarding pass per day. Every word on it comes from invitationEvents.ts and programme.ts. */}
                <div className="itinerary-pass">
                  <p className="itinerary-flight"><span>{event.flightCode}</span><span>{dock.seat} {seatForEvent(event)}</span><span>{localized(invitation.cabinLabel, locale)}</span></p>
                  <div className="itinerary-pass-body">
                    <h3 className="itinerary-date">
                      <time dateTime={event.dateIso}>
                        <span className="itinerary-weekday" aria-hidden="true">{date.weekday}</span>
                        <span className="itinerary-date-core" aria-hidden="true">
                          <strong>{date.day}</strong>
                          <span>{date.monthAndYear}</span>
                        </span>
                        <span className="visually-hidden">{displayDate}</span>
                      </time>
                    </h3>
                    <div className="itinerary-event-heading">
                      <h4>{localized(event.title, locale)}</h4>
                      <p>{event.time}</p>
                    </div>
                  </div>
                  <div className="itinerary-plan">
                    <p className="itinerary-plan-label" aria-hidden="true">{design.flightPlan}</p>
                    <div className="event-programme-track">
                      <span className="event-programme-line" aria-hidden="true" />
                      <span className="event-programme-plane" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 22 4.5 3.5 12 7l7.5-3.5L12 22Z" /></svg></span>
                      <ol className="event-programme">
                        {event.programme.map((item, index) => {
                          const placeholder = item.time === '--:--';
                          return (
                            <li key={`${event.id}-programme-${index}`}>
                              <span className="programme-time" aria-hidden={placeholder || undefined}>{item.time}</span>
                              <span>{localized(item.title, locale)}{placeholder ? <small className="programme-unconfirmed">{t.programmeTimePlaceholder}</small> : null}</span>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  </div>
                  <div className="itinerary-stub">
                    <dl className="venue-fields">
                      <div className="venue-hotel">
                        <dt>{t.hotel}</dt>
                        <dd>
                          <span>{invitation.hotel}</span>
                        </dd>
                      </div>
                      <div><dt>{t.ballroom}</dt><dd>{invitation.ballroom}</dd></div>
                      <div><dt>{t.terminal}</dt><dd>{invitation.terminal}</dd></div>
                    </dl>
                    <span className="itinerary-barcode" aria-hidden="true" />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <GuestInfo events={invitation.events} locale={locale} />
        <a className="itinerary-rsvp button button-text" href="#rsvp" onClick={(event) => focusSection(event, 'rsvp-title')}>{t.rsvpTitle}<ArrowDownIcon /></a>
      </section>

      <section id="venue" className="travel-section" aria-labelledby="venue-title">
        <div className="travel-arrival">
          <div className="travel-introduction" data-reveal>
            <h2 id="venue-title">{t.gettingHere}</h2>
            <div className="travel-destination" aria-hidden="true"><span>SIN</span><span>Singapore<br />Changi Airport</span></div>
            <VenueMap motion={motion} art={!lowData} living={entryMode === 'journey'} href={mapUrl} label={`${design.openMap} (${t.newTab})`} />
          </div>
          <div className="travel-venue" data-reveal>
            <img className="travel-venue-logo" src={crownePlazaLogo} width="140" height="85" loading="lazy" decoding="async" alt="" />
            <h3>{invitation.hotel}</h3>
            <p className="travel-ballroom">{locale === 'ms' ? `${t.ballroom} ${invitation.ballroom}` : `${invitation.ballroom} ${t.ballroom}`} &middot; {t.terminal} {invitation.terminal}</p>
            <address>{t.address}</address>
            <div className="travel-actions">
              <a className="button button-primary travel-directions" href={mapUrl} target="_blank" rel="noreferrer" aria-label={`${t.directions} (${t.newTab})`}>
                {t.directions}<span className="button-icon"><ArrowUpRightIcon /></span>
              </a>
              <a className="button button-secondary travel-waze" href={wazeUrl} target="_blank" rel="noreferrer" aria-label={`${dock.openInWaze} (${t.newTab})`}>
                {dock.openInWaze}<span className="button-icon"><ArrowUpRightIcon /></span>
              </a>
              <button className="button button-secondary travel-copy" type="button" onClick={() => { void copyAddress(); }}>
                {addressCopied ? design.addressCopied : design.copyAddress}
              </button>
            </div>
            <p className="visually-hidden" role="status">{addressCopied ? design.addressCopied : ''}</p>
            <FamilyContacts contacts={contacts} events={invitation.events} locale={locale} />
          </div>
        </div>
        <details className="travel-guidance">
          <summary>
            <span>{t.travelSummary}</span>
            <span className="travel-summary-chevron" aria-hidden="true" />
          </summary>
          <div className="travel-details">
            <ul>
              <li>{t.travelMrt}</li>
              <li>{t.travelJewel}</li>
              <li>{t.travelCar}</li>
              <li>{t.travelParking}</li>
            </ul>
            <p>{t.travelTime}</p>
          </div>
        </details>
      </section>

      <RsvpForm
        invitation={invitation}
        accessCredential={accessCredential}
        fingerprint={fingerprint}
        locale={locale}
        onReceiptChange={setReceipt}
      />

      <BoardingDock locale={locale} rsvpSent={!!receipt} calendarEvents={attendingEvents} stage={dockStage} gallery={gallery} />

      <footer ref={footerRef} className="site-footer">
        {!lowData ? (
          <picture className="arrival-sky" aria-hidden="true">
            <source media="(min-width: 768px)" type="image/avif" srcSet={`${base}${sceneAssets.golden.landscape.avif}`} />
            <source media="(min-width: 768px)" type="image/webp" srcSet={`${base}${sceneAssets.golden.landscape.webp}`} />
            <source type="image/avif" srcSet={`${base}${sceneAssets.golden.portrait.avif}`} />
            <img src={`${base}${sceneAssets.golden.portrait.webp}`} alt="" width="848" height="1264" loading="lazy" decoding="async" />
          </picture>
        ) : null}
        {/* The journey's golden-hour sky returns, alive, for the goodbye (phones). */}
        <LivingLoop watch={footerRef} src={`${base}${goldenArrivalVideo}`} className="arrival-sky-live" enabled={arrivalLoop} />
        <div className="site-footer-content">
          <img src={`${base}monogram-a-and-n-display.webp`} alt="" width="120" height="83" loading="lazy" decoding="async" />
          <p className="arrival-title">{declinedAll ? design.arrivalTitleDeclined : design.arrivalTitle}</p>
          <p className="arrival-body">{declinedAll ? design.arrivalBodyDeclined : design.arrivalBody}</p>
          <p className="site-footer-mark">{t.footer}</p>
          {onForget ? <button className="button button-text invitation-forget" type="button" onClick={onForget}>{t.forgetInvitation}</button> : null}
          {onClearDevice ? <details className="device-settings">
            <summary>{words.deviceSettings}</summary>
            <p>{words.clearDeviceHint}</p>
            <button className="button button-text" type="button" onClick={onClearDevice}>{words.clearDevice}</button>
          </details> : null}
          <p className="music-credit">{design.musicCredit}</p>
        </div>
      </footer>
    </main>
  );
}
