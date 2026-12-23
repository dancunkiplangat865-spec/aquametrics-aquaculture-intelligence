import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Database,
  Droplets,
  FileText,
  Scale,
  TrendingUp,
  CheckCircle2,
} from 'lucide-react';
import { AquaMetricsLogo, SafeImage } from './ui/Primitives';

import HERO_IMG from '../assets/images/hero_aquaculture_ponds_1798008041802.jpg';
import FEED_IMG from '../assets/images/module_feeding_operations_1798008043280.jpg';
import WATER_IMG from '../assets/images/module_water_monitoring_1798008043195.jpg';
import SAMPLE_IMG from '../assets/images/module_fish_sampling_1798008043478.jpg';

export function PublicLandingPage({
  onExplorePlatform,
  onOpenLogin,
  supabaseConfigured,
}: {
  onExplorePlatform: () => void;
  onOpenLogin: () => void;
  supabaseConfigured: boolean;
}) {
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactOrg, setContactOrg] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [contactError, setContactError] = useState('');
  const [contactSent, setContactSent] = useState(false);

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError('');
    if (!contactName.trim() || contactName.trim().length < 2) {
      setContactError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setContactError('Please provide a valid email address.');
      return;
    }
    if (!contactMsg.trim() || contactMsg.trim().length < 10) {
      setContactError('Please include a brief description of your inquiry (minimum 10 characters).');
      return;
    }
    setContactSent(true);
  };

  return (
    <div className="min-h-screen bg-[#F5F8F8] text-[#102A36]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#DCE5E5]">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="whitespace-nowrap shrink-0">
            <AquaMetricsLogo />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[13.5px] font-medium text-[#435B66]">
            <a
              href="#capabilities"
              className="hover:text-[#102A36] transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#modules"
              className="hover:text-[#102A36] transition-colors whitespace-nowrap shrink-0"
            >
              Modules
            </a>
            <a
              href="#methodology"
              className="hover:text-[#102A36] transition-colors whitespace-nowrap shrink-0"
            >
              Methodology
            </a>
            <a
              href="#contact"
              className="hover:text-[#102A36] transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <button
            type="button"
            onClick={onExplorePlatform}
            className="px-4 py-2 text-[13px] font-medium text-white bg-[#102A36] hover:bg-[#164E56] rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            Explore Platform
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="bg-white border-b border-[#DCE5E5]">
        <div className="max-w-[1280px] mx-auto px-6 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-[12.5px] font-medium text-[#248A78] tracking-wide mb-4">
              Aquaculture Intelligence. Better Decisions Through Data.
            </p>
            <h1
              className="font-display font-bold text-[#102A36] tracking-tight leading-[1.12] max-w-xl"
              style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.25rem)', textWrap: 'balance' }}
            >
              Smarter Aquaculture Through Data Intelligence.
            </h1>
            <p className="mt-5 text-[15.5px] text-[#435B66] leading-[1.68] max-w-[56ch]">
              Transform aquaculture records into meaningful insights. Monitor farm performance,
              improve feeding efficiency, understand production risks and support better decisions
              through data analytics.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onExplorePlatform}
                className="px-5 py-2.5 text-[14px] font-medium text-white bg-[#164E56] hover:bg-[#102A36] rounded-md transition-colors whitespace-nowrap inline-flex items-center gap-2"
              >
                Explore Platform
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#capabilities"
                className="px-5 py-2.5 text-[14px] font-medium text-[#102A36] bg-white border border-[#C7D6D6] hover:border-[#164E56] rounded-md transition-colors whitespace-nowrap"
              >
                Discover Our Capabilities
              </a>
              <button
                type="button"
                onClick={onOpenLogin}
                className="px-3 py-2.5 text-[13.5px] font-medium text-[#164E56] hover:text-[#102A36] underline-offset-4 hover:underline whitespace-nowrap"
              >
                Sign In to Workspace
              </button>
            </div>

            <div className="mt-9 pt-6 border-t border-[#E6EEEE] flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px] text-[#5B727D]">
              <span>PostgreSQL &amp; Supabase Ready</span>
              <span aria-hidden="true">·</span>
              <span>Multi-Species Tracking</span>
              <span aria-hidden="true">·</span>
              <span>Kenya &amp; Regional Systems</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-lg overflow-hidden border border-[#DCE5E5] bg-[#102A36] relative min-h-[280px] lg:min-h-[410px]">
              <SafeImage
                src={HERO_IMG}
                alt="Rectangular earthen aquaculture fish ponds in the Kenyan highlands at early morning light"
                fallbackTitle="Kenyan Earthen Aquaculture Ponds"
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B1E27]/85 via-[#0B1E27]/35 to-transparent p-5">
                <p className="text-[12px] text-white/90 font-medium">
                  Pond-based production monitoring · Earthen ponds, lined tanks &amp; cage culture
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Introduction & Field Disciplines (Asymmetric Editorial Strip) */}
      <section id="capabilities" className="max-w-[1280px] mx-auto px-6 py-16 lg:py-20">
        <div className="grid lg:grid-cols-12 gap-10 items-end mb-12">
          <div className="lg:col-span-7">
            <p className="text-[12px] font-medium text-[#248A78] mb-2">Platform Capabilities</p>
            <h2
              className="font-display text-[26px] lg:text-[32px] font-semibold text-[#102A36] tracking-tight leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Built around the records fish farms actually keep.
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="text-[14.5px] text-[#435B66] leading-relaxed">
              AquaMetrics structures pond inventories, stocking batches, feed logs, biometric
              samples, water readings, mortality records, and harvest sales into a transparent
              analytical environment with explicit calculation definitions.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <article className="bg-white border border-[#DCE5E5] rounded-lg overflow-hidden flex flex-col">
            <div className="aspect-[4/3] w-full overflow-hidden bg-[#102A36]">
              <SafeImage
                src={FEED_IMG}
                alt="Aquaculture manager weighing pelleted tilapia feed beside an earthen pond"
                fallbackTitle="Feed Efficiency Operations"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col">
              <p className="text-[12px] font-mono text-[#248A78] mb-1.5">01. Feed Intelligence</p>
              <h3 className="font-display text-[16px] font-semibold text-[#102A36]">
                Feed Conversion &amp; Cost Discipline
              </h3>
              <p className="mt-2 text-[13.5px] text-[#516873] leading-relaxed">
                Track feed usage by pond, batch, and formulation. FCR is computed strictly when
                compatible feed and net biomass gain observations are available.
              </p>
            </div>
          </article>

          <article className="bg-white border border-[#DCE5E5] rounded-lg overflow-hidden flex flex-col">
            <div className="aspect-[4/3] w-full overflow-hidden bg-[#102A36]">
              <SafeImage
                src={WATER_IMG}
                alt="Aquaculture researcher measuring dissolved oxygen and pH at pond edge with handheld sensor probe"
                fallbackTitle="Water Quality Monitoring"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col">
              <p className="text-[12px] font-mono text-[#248A78] mb-1.5">02. Water Quality</p>
              <h3 className="font-display text-[16px] font-semibold text-[#102A36]">
                Configurable Threshold Monitoring
              </h3>
              <p className="mt-2 text-[13.5px] text-[#516873] leading-relaxed">
                Record dissolved oxygen, pH, temperature, and ammonia over time. Adjust warning
                bands per fish species and farming system instead of relying on fixed assumptions.
              </p>
            </div>
          </article>

          <article className="bg-white border border-[#DCE5E5] rounded-lg overflow-hidden flex flex-col">
            <div className="aspect-[4/3] w-full overflow-hidden bg-[#102A36]">
              <SafeImage
                src={SAMPLE_IMG}
                alt="Biometric sampling of Nile tilapia on a sunlit stainless steel workbench with scale and notebook"
                fallbackTitle="Biometric Growth Sampling"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col">
              <p className="text-[12px] font-mono text-[#248A78] mb-1.5">03. Growth &amp; Biometrics</p>
              <h3 className="font-display text-[16px] font-semibold text-[#102A36]">
                Specific Growth Rate &amp; Readiness
              </h3>
              <p className="mt-2 text-[13.5px] text-[#516873] leading-relaxed">
                Evaluate dated weight samples across production cycles to quantify weight gain,
                SGR, and harvest readiness without extrapolating missing observations.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* Analytics Modules Grid (clean hairline surfaces, asymmetric density) */}
      <section id="modules" className="bg-white border-y border-[#DCE5E5]">
        <div className="max-w-[1280px] mx-auto px-6 py-16 lg:py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-[12px] font-medium text-[#248A78] mb-2">Integrated Workspace</p>
            <h2 className="font-display text-[26px] lg:text-[30px] font-semibold text-[#102A36] tracking-tight">
              Comprehensive Analytics Across Every Operational Layer
            </h2>
            <p className="mt-2.5 text-[14.5px] text-[#435B66] leading-relaxed">
              Designed for farm managers, aquaculture researchers, and fisheries stakeholders who
              require verifiable calculations and direct database transparency.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-[#E6EEEE]">
            {[
              {
                icon: BarChart3,
                title: 'Production & Pond Analytics',
                desc: 'Compare stocking counts, harvest biomass, species yield, and pond utilization across dated production batches.',
              },
              {
                icon: Droplets,
                title: 'Mortality & Risk Investigation',
                desc: 'Track daily and monthly mortality alongside water-quality readings, explicitly distinguishing statistical association from causation.',
              },
              {
                icon: Scale,
                title: 'Harvest, Sales & Pricing',
                desc: 'Monitor harvest volumes, average market weight, customer distribution, realized price per kilogram, and gross revenue.',
              },
              {
                icon: TrendingUp,
                title: 'Financial Performance',
                desc: 'Review operating costs, feed expenditure share, cost per kilogram harvested, and monthly operating results without double counting.',
              },
              {
                icon: FileText,
                title: 'Research Centre & Methodology',
                desc: 'Explore research questions, KPI definitions, data completeness checks, limitations, and downloadable summary reports.',
              },
              {
                icon: Database,
                title: 'Supabase Schema & Data Management',
                desc: 'Inspect your existing PostgreSQL tables dynamically, respect Row Level Security, and import or export CSV datasets safely.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="p-6 border-r border-b border-[#E6EEEE] flex flex-col justify-between"
              >
                <div>
                  <item.icon className="w-5 h-5 text-[#164E56] mb-3.5" strokeWidth={1.75} />
                  <h3 className="font-display text-[15.5px] font-semibold text-[#102A36]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[13.5px] text-[#516873] leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works & Research Integrity */}
      <section id="methodology" className="max-w-[1280px] mx-auto px-6 py-16 lg:py-20">
        <div className="grid lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5">
            <p className="text-[12px] font-medium text-[#248A78] mb-2">Scientific Rigor &amp; Architecture</p>
            <h2 className="font-display text-[26px] font-semibold text-[#102A36] tracking-tight leading-snug">
              Evidence-based workflow without invented figures
            </h2>
            <p className="mt-3 text-[14.5px] text-[#435B66] leading-relaxed">
              Every dashboard metric traces directly to database records or clearly labeled
              synthetic demonstration data. Missing metrics display &ldquo;Not available&rdquo;
              rather than placeholder estimates, and predictive modelling modules display honest
              connection status until trained Python models are attached.
            </p>
            <div className="mt-6 pt-6 border-t border-[#DCE5E5] text-[13px] text-[#435B66] space-y-2">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#248A78] mt-0.5 shrink-0" />
                <span>
                  Server-side Supabase PostgreSQL proxy preserves Row Level Security and keeps
                  environment credentials off the browser.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#248A78] mt-0.5 shrink-0" />
                <span>
                  Built-in synthetic workbook is explicitly watermarked as demonstration data, not
                  verified farm observations.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#248A78] mt-0.5 shrink-0" />
                <span>
                  Ready for future Python ML forecasting endpoints via structured REST API
                  contracts.
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-5">
            {[
              {
                step: 'Step 01',
                title: 'Connect Existing Database',
                body: 'Link your AquaMetrics Supabase PostgreSQL project using server-side environment secrets. No duplicate database or destructive table changes.',
              },
              {
                step: 'Step 02',
                title: 'Inspect Schema & Validate',
                body: 'Discover actual public tables, columns, and row counts before writing queries. Flag missing fields, null values, and threshold alerts.',
              },
              {
                step: 'Step 03',
                title: 'Monitor & Analyse Operations',
                body: 'Filter across dates, ponds, batches, and fish species to evaluate FCR, SGR, mortality associations, water stability, and operating margins.',
              },
              {
                step: 'Step 04',
                title: 'Export Research Evidence',
                body: 'Download filtered CSV datasets, KPI methodology summaries, and structured data-quality briefs for stakeholders and researchers.',
              },
            ].map((s) => (
              <div key={s.step} className="bg-white border border-[#DCE5E5] rounded-lg p-5">
                <p className="font-mono text-[11.5px] text-[#248A78] mb-2">{s.step}</p>
                <h3 className="font-display text-[15.5px] font-semibold text-[#102A36]">{s.title}</h3>
                <p className="mt-2 text-[13.5px] text-[#516873] leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="bg-white border-t border-[#DCE5E5]">
        <div className="max-w-[1280px] mx-auto px-6 py-16 lg:py-20 grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5">
            <p className="text-[12px] font-medium text-[#248A78] mb-2">Contact &amp; Inquiries</p>
            <h2 className="font-display text-[26px] font-semibold text-[#102A36] tracking-tight">
              Discuss deployment, research collaboration or farm onboarding
            </h2>
            <p className="mt-3 text-[14.5px] text-[#435B66] leading-relaxed">
              Reach out for technical questions regarding schema mapping, aquaculture data
              standardization, or future predictive model integration.
            </p>
            <div className="mt-6 text-[13px] text-[#5B727D] space-y-1.5">
              <p>
                <strong className="text-[#102A36]">Current server connection: </strong>
                {supabaseConfigured
                  ? 'Supabase environment variables detected'
                  : 'Synthetic demonstration mode available while credentials are configured'}
              </p>
              <p>Focus: Pond, lined-tank, and cage aquaculture analytics in Kenya and East Africa</p>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#F5F8F8] border border-[#DCE5E5] rounded-lg p-6">
            {contactSent ? (
              <div className="py-8 text-center">
                <CheckCircle2 className="w-8 h-8 text-[#248A78] mx-auto mb-3" />
                <h3 className="font-display text-[17px] font-semibold text-[#102A36]">
                  Inquiry recorded locally
                </h3>
                <p className="text-[13.5px] text-[#516873] mt-1.5 max-w-md mx-auto">
                  Thank you, {contactName}. No outbound email server is configured in this preview
                  environment; please connect your preferred mail provider before public launch.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setContactSent(false);
                    setContactName('');
                    setContactEmail('');
                    setContactOrg('');
                    setContactMsg('');
                  }}
                  className="mt-5 px-4 py-2 text-[13px] font-medium text-[#164E56] border border-[#C7D6D6] bg-white rounded-md hover:border-[#164E56]"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-4" noValidate>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12.5px] font-medium text-[#102A36] mb-1">
                      Full name
                    </label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="w-full px-3 py-2 text-[13.5px] bg-white border border-[#DCE5E5] rounded-md focus:outline-none focus:border-[#248A78]"
                      placeholder="Your name"
                    />
                  </div>
                  <div>
                    <label className="block text-[12.5px] font-medium text-[#102A36] mb-1">
                      Email address
                    </label>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className="w-full px-3 py-2 text-[13.5px] bg-white border border-[#DCE5E5] rounded-md focus:outline-none focus:border-[#248A78]"
                      placeholder="name@organization.org"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium text-[#102A36] mb-1">
                    Farm or organization (optional)
                  </label>
                  <input
                    type="text"
                    value={contactOrg}
                    onChange={(e) => setContactOrg(e.target.value)}
                    className="w-full px-3 py-2 text-[13.5px] bg-white border border-[#DCE5E5] rounded-md focus:outline-none focus:border-[#248A78]"
                    placeholder="Organization or research unit"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-medium text-[#102A36] mb-1">
                    Message
                  </label>
                  <textarea
                    rows={4}
                    value={contactMsg}
                    onChange={(e) => setContactMsg(e.target.value)}
                    className="w-full px-3 py-2 text-[13.5px] bg-white border border-[#DCE5E5] rounded-md focus:outline-none focus:border-[#248A78]"
                    placeholder="Describe your aquaculture operation, dataset, or analytics goals..."
                  />
                </div>
                {contactError && (
                  <p className="text-[12.5px] text-[#B91C1C]" role="alert">
                    {contactError}
                  </p>
                )}
                <button
                  type="submit"
                  className="px-5 py-2.5 text-[13.5px] font-medium text-white bg-[#102A36] hover:bg-[#164E56] rounded-md transition-colors"
                >
                  Submit Inquiry
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#102A36] text-white/80">
        <div className="max-w-[1280px] mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <AquaMetricsLogo inverted />
            <p className="text-[12.5px] text-white/65 mt-2">
              Aquaculture Intelligence. Better Decisions Through Data.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-[12.5px] text-white/75">
            <a href="#capabilities" className="hover:text-white transition-colors">
              Capabilities
            </a>
            <a href="#modules" className="hover:text-white transition-colors">
              Modules
            </a>
            <a href="#methodology" className="hover:text-white transition-colors">
              Methodology
            </a>
            <button
              type="button"
              onClick={onExplorePlatform}
              className="hover:text-white transition-colors"
            >
              Analytics Workspace
            </button>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-[1280px] mx-auto px-6 py-4 text-[11.5px] text-white/55 flex flex-wrap items-center justify-between gap-3">
            <span>© {new Date().getFullYear()} AquaMetrics Platform</span>
            <span>No unsupported institutional affiliations or unverified farm metrics.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
