'use client'

import { useState, useEffect } from 'react'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import Navigation from '@/components/Navigation'
import Footer from '@/components/Footer'
import PageIntro from '@/components/PageIntro'
import alenaPetrTestimonial from './alenaPetrTestimonial'

const TESTIMONIALS = [
  alenaPetrTestimonial,
  {
    name: 'Karolina Koprivova Brunnerova',
    quote: {
      cs: `S firmou Domy v Itálii máme naprosto skvělou zkušenost a můžeme je jedině doporučit! ❤️

Obrovské poděkování patří Lucovi a Lucii, kteří nás celým procesem koupě našeho domu provedli od samého začátku až do konce. Objížděli s námi jednotlivé nemovitosti, pomáhali nám s výběrem, zařídili veškeré potřebné náležitosti a postarali se o celý proces od prohlídek až po vyřízení dokumentů a samotnou koupi domu.
Co ale oceňujeme úplně nejvíc, je jejich přístup a ochota pomáhat i po dokončení koupě. Kdykoliv jsme něco potřebovali, byli nám k dispozici.😍
Koupě nemovitosti v zahraničí může být poměrně náročná a bez jejich pomoci bychom si celý proces jen těžko dokázali představit. Jsme moc rádi, že jsme si vybrali právě je.
Ještě jednou moc děkujeme za všechno! Pokud přemýšlíte o koupi nemovitosti v Itálii, Domy v Itálii můžeme z vlastní zkušenosti opravdu doporučit. 🇮🇹❤️`,
      it: `Con Domy v Itálii abbiamo avuto un'esperienza davvero fantastica e non possiamo che consigliarli! ❤️

Un enorme grazie a Luca e Lucie, che ci hanno accompagnato lungo tutto il percorso di acquisto della nostra casa, dall'inizio alla fine. Hanno visitato con noi i vari immobili, ci hanno aiutato a scegliere, hanno organizzato tutto il necessario e si sono occupati dell'intero processo, dalle visite alla gestione dei documenti fino all'acquisto della casa.
Quello che apprezziamo di più, però, è il loro modo di lavorare e la disponibilità ad aiutarci anche dopo l'acquisto. Ogni volta che abbiamo avuto bisogno di qualcosa, sono stati a nostra disposizione. 😍
Acquistare un immobile all'estero può essere piuttosto impegnativo e senza il loro aiuto facciamo fatica a immaginare come avremmo affrontato tutto il percorso. Siamo davvero felici di aver scelto proprio loro.
Grazie ancora di tutto! Se state pensando di acquistare un immobile in Italia, possiamo davvero consigliare Domy v Itálii per esperienza personale. 🇮🇹❤️`,
      en: `We had an absolutely wonderful experience with Domy v Itálii and can wholeheartedly recommend them! ❤️

A huge thank you to Luca and Lucie, who guided us through the entire process of buying our house from start to finish. They visited properties with us, helped us choose, arranged everything necessary, and took care of the whole process, from viewings and paperwork to the purchase itself.
What we appreciate most, though, is their approach and willingness to help even after the purchase was complete. Whenever we needed anything, they were there for us. 😍
Buying a property abroad can be quite challenging, and it is hard to imagine going through the process without their help. We are so glad we chose them.
Thank you again for everything! If you are thinking of buying a property in Italy, we can truly recommend Domy v Itálii from our own experience. 🇮🇹❤️`,
    },
  },
  {
    name: 'Adéla Babišová',
    tag: 'Umbria',
    quote: {
      cs: 'Koupě domů v zahraničí má svoje specifika a rozhodně bych to nepodcenila. Sama jsem se přesvědčila, že tam je tolik detailů, které je lepší vždy ověřit a prověřit. Sama bych se do tohoto procesu nepouštěla — moje nejlepší rozhodnutí bylo spojit síly s Domy v Itálii a nechat si krýt záda od parťáka, který tomu rozumí, má zkušenosti a odhalil chyby v kupní smlouvě, které chystala italská realitka. Vykomunikovala veškeré termíny s notářem a veškerou dokumentaci zkontrolovali do posledního písmenka. Servis vážně na jedničku s hvězdičkou.',
      it: 'L’acquisto di una casa all’estero ha le sue particolarità e non lo sottovaluterei assolutamente. Mi sono resa conto personalmente di quanti dettagli sia sempre meglio verificare e controllare. Non affronterei questo processo da sola: la mia decisione migliore è stata unire le forze con Domy v Itálii e affidarmi a un partner competente ed esperto, che ha scoperto degli errori nel contratto di compravendita preparato dall’agenzia immobiliare italiana. Ha coordinato tutte le scadenze con il notaio e ogni documento è stato controllato fino all’ultima lettera. Un servizio davvero da dieci e lode.',
      en: 'Buying a home abroad has its own particularities, and I definitely would not underestimate them. I discovered for myself how many details are better checked and verified. I would not undertake this process alone—my best decision was joining forces with Domy v Itálii and relying on an experienced partner who understood the process and uncovered errors in the purchase contract prepared by the Italian estate agency. They coordinated every deadline with the notary and checked all documentation down to the last letter. Truly first-class service.',
    },
  },
  {
    name: 'Lenka Kluková',
    tag: 'Slovensko',
    quote: {
      cs: 'Původně jsme si chtěli zabezpečit dom po vlastní ose, ale velmi rychle jsme zjistili, že italské agentury nezdvihají zahraniční čísla a většina agentů parla solo italiano. Domy v Itálii byla ta správná volba — vstřícný a rychlý přístup, ochota poradit, promptná komunikace s realitními agenturami a prověření zásadních informací o nemovitostech, které většinou nejsou uvedeny v inzerátech. Za nás absolutní spokojenost.',
      it: 'Inizialmente volevamo trovare una casa per conto nostro, ma ci siamo resi conto molto presto che le agenzie italiane non rispondono ai numeri stranieri e che la maggior parte degli agenti parla solo italiano. Domy v Itálii è stata la scelta giusta: un approccio disponibile e rapido, la volontà di consigliare, una comunicazione tempestiva con le agenzie immobiliari e la verifica di informazioni essenziali sugli immobili che spesso non compaiono negli annunci. Da parte nostra, soddisfazione assoluta.',
      en: 'At first we wanted to find a house on our own, but we quickly discovered that Italian agencies do not answer foreign numbers and that most agents speak only Italian. Domy v Itálii was the right choice: a helpful and fast approach, a willingness to advise us, prompt communication with estate agencies, and verification of essential property information that is usually missing from listings. We are completely satisfied.',
    },
  },
  {
    name: 'Marcela Dejlová',
    tag: 'Itálie',
    quote: {
      cs: 'Děkuji za perfektní servis, pomoc při koupi domu včetně všech nezbytných úředních procedur, osobní asistenci a neuvěřitelně vstřícné, milé a přátelské jednání. Zdravím z Itálie.',
      it: 'Grazie per il servizio perfetto, per l’aiuto nell’acquisto della casa, comprese tutte le necessarie procedure amministrative, per l’assistenza personale e per l’atteggiamento incredibilmente disponibile, gentile e amichevole. Un saluto dall’Italia.',
      en: 'Thank you for the perfect service, the help with buying my house—including all the necessary administrative procedures—the personal assistance, and the incredibly helpful, kind, and friendly approach. Greetings from Italy.',
    },
  },
  {
    name: 'Jaroslav Sloupský',
    tag: 'Itálie',
    quote: {
      cs: 'Absolvoval jsem koupi s těmito úžasnými lidmi a mohu jenom doporučit. Koupě domu není jenom podpis ani náhodou, starosti v podstatě napořád a pokud nevládnete jazykem dostanete se do těžkých situací co chvíli. My jsme se nakonec stali přáteli dofám napořád. Děkuji moc touto cestou Lucii a Lucovi 😘😘😘',
      it: 'Ho affrontato l’acquisto insieme a queste persone meravigliose e non posso che raccomandarle. Comprare una casa non significa affatto soltanto firmare: le preoccupazioni sono praticamente continue e, se non si padroneggia la lingua, ci si ritrova spesso in situazioni difficili. Alla fine siamo diventati amici, spero per sempre. Con queste parole ringrazio di cuore Lucie e Luca 😘😘😘',
      en: 'I went through the purchase with these wonderful people and can only recommend them. Buying a house is by no means just about signing papers—the concerns are practically ongoing, and if you do not speak the language, you can find yourself in difficult situations at every turn. In the end we became friends, hopefully forever. I would like to thank Lucie and Luca very much this way 😘😘😘',
    },
  },
]

const pageLabels = {
  badge: {
    cs: 'Reference',
    it: 'Referenze',
    en: 'References',
  },
  title: {
    cs: 'Reference',
    it: 'Referenze',
    en: 'References',
  },
  subtitle: {
    cs: 'Co říkají klienti, kteří koupili nemovitost v Itálii s naší pomocí.',
    it: 'Cosa dicono i clienti che hanno acquistato un immobile in Italia con il nostro aiuto.',
    en: 'What clients say after buying property in Italy with our help.',
  },
  ctaHeading: {
    cs: 'Chcete být dalším spokojeným klientem?',
    it: 'Vuoi essere il prossimo cliente soddisfatto?',
    en: 'Want to be the next happy client?',
  },
  ctaSubtext: {
    cs: 'Rezervujte si bezplatnou konzultaci a zjistěte, jak vám můžeme pomoci.',
    it: 'Prenota una consulenza gratuita e scopri come possiamo aiutarti.',
    en: 'Book a free consultation and find out how we can help you.',
  },
  ctaButton: {
    cs: 'Rezervovat konzultaci zdarma',
    it: 'Prenota consulenza gratuita',
    en: 'Book a Free Consultation',
  },
}

export default function ReferencePage() {
  const [language, setLanguage] = useState('cs')

  useEffect(() => {
    const savedLanguage = localStorage.getItem('preferred-language')
    if (savedLanguage) {
      setLanguage(savedLanguage)
      document.documentElement.lang = savedLanguage
    }

    const handleLanguageChange = (event) => {
      setLanguage(event.detail)
      document.documentElement.lang = event.detail
    }

    window.addEventListener('languageChange', handleLanguageChange)
    return () => window.removeEventListener('languageChange', handleLanguageChange)
  }, [])

  const t = (key) => pageLabels[key]?.[language] ?? pageLabels[key]?.cs ?? ''

  return (
    <div className="site-page min-h-screen bg-[#f7f4ed]">
      <Navigation />

      <PageIntro eyebrow={t('badge')} title={t('title')}>
        <p>{t('subtitle')}</p>
      </PageIntro>

      {/* Testimonial list */}
      <div className="container mx-auto px-6 py-16 md:py-24">
        <div className="space-y-6">
          {TESTIMONIALS.map((item, i) => {
            const name = typeof item.name === 'string' ? item.name : (item.name[language] ?? item.name.cs)
            const quote = item.quote[language] ?? item.quote.cs

            return (
              <article
                key={i}
                className="rounded-[1.75rem] bg-white p-8 shadow-[0_18px_50px_rgba(14,21,46,0.07)] md:p-10"
              >
                <blockquote className={`mb-6 whitespace-pre-line italic leading-[1.85] text-slate-600 ${item.images ? 'text-base md:text-lg' : 'text-lg md:text-xl'}`}>
                  &ldquo;{Array.isArray(quote) ? quote.join('\n\n') : quote}&rdquo;
                </blockquote>
                {item.images && (
                  <div className="mb-6 flex flex-wrap gap-3">
                    {item.images.map((photo) => (
                      <Image
                        key={photo.src}
                        src={photo.src}
                        alt={photo.alt[language] ?? photo.alt.cs}
                        width={1920}
                        height={1080}
                        sizes="(max-width: 640px) 160px, 192px"
                        className="aspect-video w-40 rounded-xl object-cover sm:w-48"
                      />
                    ))}
                  </div>
                )}
                <footer className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-copper-100 flex items-center justify-center flex-shrink-0">
                    <span className="text-sm font-bold text-copper-700">{name.charAt(0)}</span>
                  </div>
                  <span className="font-bold text-slate-800">{name}</span>
                </footer>
              </article>
            )
          })}
        </div>

        {/* CTA block */}
        <div className="mt-20">
          <div className="rounded-[1.75rem] bg-gradient-to-br from-[#243056] to-[#0e152e] p-10 text-center md:p-16">
              <h2 className="mb-4 text-pretty text-[2.05rem] font-bold leading-[1.15] text-white">
                {t('ctaHeading')}
              </h2>
              <p className="mx-auto mb-8 max-w-xl text-lg leading-snug text-white/80">
                {t('ctaSubtext')}
              </p>
              <Link
                href="/book-call"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#c7895b] to-[#996945] px-5 py-2.5 text-base font-semibold text-white transition duration-200 hover:from-[#e8bc8a] hover:to-[#c48759]"
              >
                {t('ctaButton')}
                <ArrowRight className="h-4 w-4" />
              </Link>
          </div>
        </div>
      </div>

      <Footer language={language} />
    </div>
  )
}
