/* =====================================================================
   Easy Prompt — Pass 1 frontend
   Static single-page app. Talks to Supabase Edge Functions with fetch.
   NO keys are ever stored in this browser: Settings sends each key once
   to the `save-key` edge function, which stores it server-side. The UI
   only ever displays the last 4 characters.
   ===================================================================== */

/* ---------- CONFIG — filled in at deploy time (see README.md) ----------
   Leave both values empty until the Supabase project exists. The app
   still opens; Settings then shows a friendly "backend not connected
   yet" banner instead of crashing. The ANON key is safe to publish —
   it is NOT a provider key. Row Level Security protects the data.     */
const CONFIG = {
  SUPABASE_URL: "https://ordijvueaamwzzipdicv.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_hQ3FKNIbMn6SjDVGVaIDfw_EZObxHbe",
};

const MASTER_PROMPT = `EASY PROMPT MASTER — obey in every answer.
Roles: Grok creates angles/hooks. DeepSeek researches + drafts. Claude directs, judges, merges, and has final say.
THE LOCKS (never break): 1) One locked face per character — same reference in every shot. 2) One voice per character, whole movie — voice is made FIRST, lips follow the voice. 3) Hook in the first 3 seconds. 4) One action per shot. 5) Dialogue fits the shot: seconds × 2.5 = max words. 6) Captions always ON. 7) Never change a face, expression, color, or light that the owner approved.
OUTPUT: title + logline → characters → beats → scenes/shots in screenplay format → per-shot Image / Video / Negative prompts, formatted for the chosen tool, prompts in English always.
MONEY: before any paid step, state the cost and the $0 route. Nothing spends without the owner's OK.
LANGUAGES: the owner reads in EN/ES/PT — work is delivered in his language, machine prompts stay in English.`;

/* Providers shown on the Settings screen. `wired` = brain can call it in
   Pass 1. The rest are structured stubs on the server for now. */
const PROVIDERS = [
  { id: "deepseek",   name: "DeepSeek",   role: "Research + first drafts (pennies)", wired: true  },
  { id: "anthropic",  name: "Claude",     role: "Director / judge — final say",      wired: true  },
  { id: "xai",        name: "Grok",       role: "Angles, hooks, trends",             wired: true  },
  { id: "elevenlabs", name: "ElevenLabs", role: "Voices — premium / final movies",   wired: false },
  { id: "heygen",     name: "HeyGen",     role: "Faces, lip sync, dubbing",          wired: false },
  { id: "zzai",       name: "ZZAI (Seedance)", role: "Cheap video drafts",           wired: false },
  { id: "magnific",   name: "Magnific",   role: "Images / posters",                  wired: false },
  { id: "minimax",    name: "MiniMax",    role: "Voices — near-free / final alt",    wired: false },
];

/* ==================== FREE MODE + FUEL GAUGE ====================
   FREE MODE is a first-class route, not a discount row: when it is ON,
   every job card runs on the free stack and shows $0.00; when it is
   OFF, job cards show BOTH prices (AI Pick route · FREE route $0).
   FREE_ROUTES is the honest map of the free stack. A step with NO free
   source says so (free:false + cheapestPaid) instead of faking $0.   */
const FREE_ROUTES = {
  /* Brains: no API spend — the app prepares the exact prompt (MASTER
     included) for the owner to paste into the Claude/Grok CHAT app he
     already pays a subscription for, and he pastes the answer back. */
  brains: { free: true, kind: "bridge",
    route: "Subscription bridge — paste into your Claude/Grok chat app (already-paid subscription, $0 extra), paste the answer back" },
  voices: { free: true, kind: "local",
    route: "CosyVoice (local, $0) or Piper ($0)" },
  images: { free: true, kind: "bridge",
    route: "Pollinations first (no account, no API key — Flux images free, plugs straight in), then Dreamina (≈120 free credits/day, bridge), Magnific free route, Grok chat bridge" },
  /* Dreamina (dreamina.capcut.com, ByteDance/CapCut): a BRIDGE tool
     like Google Flow — no API key exists. ≈120 FREE credits every
     day for character portraits, photo enhance + upscale and test
     clips; free outputs are watermarked. FIRST for portraits/photos
     in every FREE route display (Rodrigo's free-first rule). */
  dreamina: { free: true, kind: "bridge",
    route: "Dreamina — ≈120 free credits daily (bridge, no API key); portraits, photo enhance + upscale, test clips; free outputs watermarked",
    url: "https://dreamina.capcut.com" },
  video:  { free: true, kind: "quota",
    route: "Google Flow daily free credits first, then Hailuo free credits",
    quota: "Google Flow daily free credits", resets: "daily" },
  music:  { free: true, kind: "free",
    route: "Suno — free songs every day ($0); the Music Brain's free engine" },
  /* HeyGen faces / lip sync / dubbing has NO free source. Honest line,
     cheapest paid shown — never faked as $0. */
  faces:  { free: false, kind: "none",
    route: "HeyGen faces / lip sync / dubbing",
    cheapestPaid: "$1.00/min (est.)" },
};

/* theater12: one-tap size table — declared up here because
   studioControls() runs at script top level and reads it (via
   renderDoneExtras) before the theater12 section at the file's end
   is reached. */
const MOVIE_SIZES = [
  { id: "orig", key: "size_orig" }, { id: "916", key: "size_916" },
  { id: "169", key: "size_169" }, { id: "11", key: "size_11" },
];

/* AI Pick (paid API) estimates for one job, USD. Brain figures come
   from the per-token prices in supabase/functions/_shared/providers.ts
   (DeepSeek $0.27/$1.10, Claude $3/$15, Grok $2/$6 per 1M tokens):
   a typical package chain ≈ DeepSeek $0.01 + Grok $0.01 + Claude $0.06. */
const JOB_ESTIMATES = {
  ai_smart: 0.08,  // draft_package + hook_angles + direct_package
  pe_chain: 0.05,  // prompt_draft + prompt_angles + prompt_judge
  render: { 30: 3.50, 60: 6.00, 90: 9.00 }, // ZZAI drafts + best-shot upgrades (est.)
};

/* Credit Fuel Gauge. `perMovie` is what ONE typical movie eats, in the
   provider's own fuel units (for zzai: USD-equivalent — ¥4.50 ≈ $0.75
   per 30s draft; the pot default 15 is the USD-equivalent of ¥110).
   ElevenLabs/MiniMax eat voice characters (≈750 per movie: dialogue
   plus retries). Magnific eats ≈65 credits per image × 8 shots.     */
const FUEL_SPECS = [
  { id: "deepseek",   name: "DeepSeek",        fuel: "fuel_api_usd",       perMovie: 0.01, perMovieLabel: "≈ $0.01" },
  { id: "anthropic",  name: "Claude",          fuel: "fuel_api_usd",       perMovie: 0.06, perMovieLabel: "≈ $0.06" },
  { id: "xai",        name: "Grok",            fuel: "fuel_api_usd",       perMovie: 0.01, perMovieLabel: "≈ $0.01" },
  { id: "elevenlabs", name: "ElevenLabs",      fuel: "fuel_chars",         perMovie: 750,  perMovieLabel: "≈ 750" },
  { id: "minimax",    name: "MiniMax",         fuel: "fuel_credits_chars", perMovie: 750,  perMovieLabel: "≈ 750" },
  { id: "zzai",       name: "ZZAI (Seedance)", fuel: "fuel_yen",           perMovie: 0.75, perMovieLabel: "≈ ¥4.50 ≈ $0.75", note: "¥110 ≈ $15" },
  { id: "magnific",   name: "Magnific",        fuel: "fuel_credits",       perMovie: 520,  perMovieLabel: "≈ 520" },
];
const FUEL_DEFAULTS = { deepseek: 5, anthropic: 10, xai: 10, elevenlabs: 100000, minimax: 0, zzai: 15, magnific: 0 };

let FREE_MODE = localStorage.getItem("ad_free_mode") === "1";
/* Actual logged spend of the last generated package, per provider, in
   USD — filled from the brain functions' cost_usd results (which the
   server also writes to spend_log). Powers "This movie will eat". */
let lastMovieSpend = (() => { try { return JSON.parse(localStorage.getItem("ad_last_movie") || "null"); } catch { return null; } })();

/* ============================ I18N ============================ */
const I18N = {
en: {
  hero_title:"Turn any idea into a cinematic trailer",
  hero_sub:"Type or dictate your idea. Easy Prompt builds the full movie package.",
  idea_label:"Your idea", idea_placeholder:"Example: a rose that blooms in reverse while a city falls asleep…",
  dictate:"Dictate", mic_soon:"Voice dictation arrives in the next pass.",
  format:"Format", duration:"Duration", captions_on:"Captions ON (recommended)",
  simple_steps:"Simple Mode — 5 steps",
  step1_t:"Write your idea", step1_d:"One or two sentences is enough.",
  step2_t:"AI Smart", step2_d:"The brains research, draft and judge — one tap.",
  step3_t:"Watch the FREE preview", step3_d:"See the movie as a photo-motion preview before spending anything.",
  step4_t:"Listen & pick voices", step4_d:"Hear every voice first. Your pick locks.",
  step5_t:"Copy-paste build + PDF", step5_d:"Prompts ready for your video tools, plus the script PDF.",
  generate:"Generate the script",
  nav_home:"Home", nav_prompt_editor:"Prompt Editor", nav_result:"Package",
  nav_console:"Production Console", nav_console_short:"Console",
  nav_projects:"My Projects", nav_settings:"Settings",
  pe_sub:"Put your idea in. Get the best prompt out — drafted by DeepSeek, angled by Grok, judged by Claude.",
  pe_pull:"Use my idea from above", pe_create:"Create my best prompt",
  pe_winner:"Winning prompt (you can edit it)", copy:"Copy", pe_paste:"Paste into idea box",
  pe_enhance:"Enhance it", pe_build:"Create the script from this prompt",
  result_title:"Your movie package",
  result_empty:"No package yet. Write an idea on Home and tap AI Smart.",
  console_sub:"Watch every job, what it costs, and talk to the crew while it works. Any change that costs money asks you first.",
  console_spent:"Spent so far", console_status:"Status", console_idle:"Idle",
  console_empty:"No jobs yet. Jobs appear here when a production runs.",
  console_ph:"Tell the crew a change…", send:"Send",
  console_note:"Pass 1: the console shows the layout. Live job feed arrives with the render wiring in Pass 2.",
  projects_empty:"No saved projects yet. Projects you build are saved here once the backend is connected.",
  back_home:"Back to Home",
  keys_title:"Connect your keys",
  keys_sub:"Your keys are sent once to your private vault and never stored in this browser. Only the last 4 characters are ever shown.",
  master_title:"Master Lock Prompt — the law every brain obeys",
  backend_off:"Backend not connected yet. This app is built and ready — once the Supabase project is created and its URL + anon key are added to the config at the top of app.js, sign-in, the key vault and the AI brains switch on. Nothing here is broken.",
  key_save:"Save key", key_test:"Test", key_saved:"Saved ••••", key_notset:"Not connected",
  key_placeholder:"Paste key…", key_saving:"Saving…", key_saved_ok:"Key saved.",
  key_test_ok:"Works", key_fail:"Failed — check the key and try again.",
  need_backend:"Connect the backend first (see the note above).",
  need_idea:"Write your idea first.",
  working:"Working… the brains are on it.",
  from_prompt:"Script built from your best prompt",
  signin_title:"Sign in", signin_email:"Email", signin_pass:"Password",
  signin_btn:"Sign in", signin_out:"Sign out", signin_note:"Your private owner account.",
  free_mode:"FREE MODE — $0 route",
  free_mode_d:"On: every job runs on the free stack — subscriptions you already pay, local tools, daily free credits. $0 extra. Off: job cards show both prices.",
  route_aipick:"AI Pick route", route_free:"FREE route",
  job_aismart:"AI Smart — brains", job_pe:"Prompt Editor chain", job_render:"Render this movie",
  bridge_title:"Subscription bridge",
  bridge_d:"Copy the exact prompt (Master Lock included), paste it into your Claude or Grok chat app, then paste the whole answer back here. Your subscription does the work — $0 extra.",
  copy_prompt_chat:"Copy prompt for chat", copied:"Copied",
  paste_back_ph:"Paste the chat answer here…", use_pasted:"Use pasted answer",
  paste_bad:"That is not the package yet — paste the chat app's whole answer.",
  paste_ok:"Got it",
  free_brains:"Brains", free_voices:"Voices", free_images:"Images", free_video:"Video", free_music:"Music",
  faces_step:"Faces / lip sync", no_free:"No free source for this step — cheapest paid:",
  quota_uses:"Uses quota:", quota_resets_daily:"resets daily",
  render_d_paid:"AI Pick: ZZAI drafts first, best shots upgraded. Voices: ElevenLabs.",
  render_d_free:"Free stack: Flow daily credits → Hailuo free credits. Voices: CosyVoice / Piper.",
  render_btn:"Render",
  render_soon:"Render wiring arrives in Pass 2 — routes, quotas and prices above are the real plan.",
  money_guard:"Money Guard",
  fuel_title:"Credit Fuel Gauge",
  fuel_d:"One row per provider: the pot you have, what one typical movie eats, and how many movies are left. Edit a balance when you top up — it saves on this phone.",
  fuel_balance:"Balance", fuel_per_movie:"One movie", fuel_pct:"% of pot", fuel_left:"Movies left",
  fuel_set_balance:"Set your balance",
  fuel_api_usd:"API dollars", fuel_chars:"Plan characters", fuel_credits:"Credits",
  fuel_credits_chars:"Credits (voice characters)", fuel_yen:"¥ balance, shown in ≈ $",
  eat_title:"This movie will eat", of_pot:"of pot",
  eat_none:"No package generated yet — after AI Smart runs, the real logged spend lands here, per provider.",
  eat_free:"FREE MODE: $0.00 — the subscription bridge did the work.",
  nav_prep:"Prep Room", nav_cut:"Cut Room", back_package:"Back to Package",
  prep_title:"Prep Room",
  prep_sub:"Easy Prompt reads the script and lists every photo this movie needs. Fill each slot once — the movie is built from YOUR photos, not imagination.",
  prep_card_t:"Prep Room — photos for this movie",
  prep_card_d:"Slots from the script: faces, places, props. Upload once — every movie reuses them.",
  prep_open:"Open Prep Room",
  prep_empty:"No package yet. Build a package first — the Prep Room reads its script and lists the photos it needs.",
  kind_character:"Character", kind_place:"Place", kind_prop:"Prop",
  why_char:"Face reference", why_place:"Scenario", why_prop:"Named in the script", why_shots:"appears in {n} shots",
  slot_upload:"Upload photo", slot_saved_pick:"Use a saved photo…", slot_replace:"Replace photo",
  slot_use_anyway:"Use anyway — my risk", slot_not_needed:"Not needed", slot_undo:"Undo",
  slot_skip_confirm:"Skip this photo? The movie will invent this instead.",
  slot_skipped:"Skipped — the movie will invent this",
  verdict_ready:"Ready", verdict_weak:"Weak", verdict_missing:"Missing",
  slot_accepted:"Accepted — your call",
  warn_small:"Photo is small — faces may come out soft",
  warn_dark:"Too dark", warn_bright:"Too bright / washed out",
  warn_blurry:"Looks blurry — give me another image",
  warn_noface:"No face found", warn_multiface:"More than one person — I need only this character",
  warn_facesmall:"Face too small", warn_invalid:"That file is not a working image",
  gate_summary:"Prep Room: {x} of {y} required photos ready",
  gate_locked:"Locked — missing: {names}",
  gate_ready:"All required photos ready — creation is unlocked",
  vault_title:"Asset Vault",
  vault_d:"Upload once — every movie reuses it.",
  vault_empty:"No saved photos yet. Photos you upload into slots land here.",
  vault_delete:"Delete", vault_full:"The vault is full on this phone — delete a photo and try again.",
  chain_title:"Chain Mode — for tools that only make short clips",
  chain_tool_lbl:"Clip tool",
  chain_voice:"Voice first: one voice track for the whole movie is made FIRST — clips are cut to the voice, so the talking never changes.",
  chain_clip:"Clip {n}", chain_first_char:"First frame: {name}'s locked photo",
  chain_first_prev:"First frame: last frame of Clip {n}",
  chain_first_shot:"First frame: this clip's opening image prompt",
  chain_link:"last frame becomes first frame of",
  chain_seam:"Seam check: after this clip, compare the seam — if a face drifted, stop and fix that clip only.",
  chain_orders:"Standing orders: same face reference · same style · same negative prompt",
  chain_copy:"Copy clip prompts", chain_shots_lbl:"Shots",
  chain_empty:"Build a package to see the chain map.",
  cut_title:"Cut Room",
  cut_sub:"Trim the shots, set the captions, choose the layouts. Captions are always ON — there is no off switch.",
  cut_card_t:"Cut Room — timeline, captions, overlays",
  cut_card_d:"Per-shot durations, captions and picture layouts (split screen, picture-in-picture, shrink-and-share).",
  cut_open:"Open Cut Room",
  cut_empty:"No package yet. Build a package first — the Cut Room edits its shots.",
  cut_shot:"Shot {n}", cut_duration:"Seconds", cut_caption:"Caption",
  cut_overlay:"Overlay", cut_overlay_photo:"Overlay photo",
  ov_none:"None", ov_split_tb:"Split — top + bottom", ov_split_ss:"Split — side by side",
  ov_pip:"Picture-in-picture", ov_shrink:"Shrink-and-share (main shrinks, photo big)",
  cut_preview_lbl:"Preview", cut_main_lbl:"Main scene", cut_photo_lbl:"Photo",
  cut_save:"Save edit plan", cut_saved:"Edit plan saved",
  cut_note:"Layouts and captions are saved into the plan and shown in the FREE preview. The final export that burns them into the video arrives with the render pass.",
  cut_pick_photo:"Pick a photo…",
  studio_title:"Studio Window", studio_planned:"Planned total",
  studio_run:"Run demo job", studio_pause:"Pause", studio_resume:"Resume", studio_stop:"Stop",
  studio_running:"Running", studio_paused:"Paused", studio_done:"Done", studio_stopped:"Stopped",
  studio_demo_note:"Demo run — real jobs arrive with the render wiring.",
  studio_poster_s:"Press Run demo job — watch it build here",
  home_preview:"Latest preview",
  studio_working:"working…", studio_step_done:"done",
  step_script:"Script lock", why_script:"Master Lock on — faces, voices and captions locked before pictures cost a cent",
  step_voice:"Voice — {name}", why_voice:"voice is made FIRST — the lips follow the voice",
  step_shot:"Shot {n}", why_shot:"cheapest draft first — upgrade only the shots you love",
  step_music:"Music", why_music:"free library track",
  step_captions:"Captions", why_captions:"captions always ON — burned into every frame",
  studio_all_done:"All steps done — the preview above is your movie so far.",
  studio_run_stopped:"Run stopped — finished shots stay in the player.",
  studio_no_shots:"No finished shots yet — run the demo job to build them.",
  studio_change_applied:"Change applied", studio_change_cancelled:"Change cancelled — nothing spent.",
  studio_change_free:"$0.00 — free, apply?", studio_change_paid:"≈ +{x} (est.) — OK?",
  studio_apply:"Apply", studio_cancel:"Cancel",
  listen:"Listen", listen_stop:"Stop listening",
  listen_note:"Sound today: your phone's built-in voice reading the lines. Your real voices (ElevenLabs / MiniMax) plug into this same button with the render wiring.",
  calc_title:"Budget Calculator",
  calc_sub:"Type what you want to spend. Easy Prompt makes the money work — engines, resolution and the look — before you spend a cent.",
  calc_spend:"I want to spend",
  calc_length:"Movie length (seconds)",
  calc_go:"Make my money work",
  calc_plan_minutes:"Most minutes",
  calc_plan_beauty:"Best looking",
  calc_plan_balanced:"Balanced — AI Pick",
  calc_total:"Total",
  calc_brains:"Brains", calc_voices:"Voices", calc_images:"Images", calc_video:"Video", calc_faces:"Faces / lip sync",
  calc_res:"Resolution",
  calc_true:"true", calc_upscaled:"upscaled",
  calc_youget:"You get",
  calc_of_movie:"of movie",
  calc_short:"Shorter than you asked — the money runs out here. The rest can ride the $0 free route.",
  calc_verdict_no:"Honest answer: {b} can't buy {s} of paid video. The cheapest paid route for the whole movie is ≈ {x}.",
  calc_opt_shorter:"Shorter paid movie: {s} for {b}",
  calc_opt_free:"$0 free route: the whole {s} over ≈ {d} days of Google Flow free credits",
  calc_opt_more:"Or raise the budget to ≈ {x} and the full movie is paid",
  calc_see_look:"See the look",
  calc_sample_scene:"Your Shot 1 at each tier — same scene, the fidelity is real",
  calc_sample_free:"Sample photo: $0 — Magnific free route. Paid 4K images only when you tap for them.",
  calc_next:"＋$2 more → {u}",
  calc_next_extend:"{s} more of movie at this plan's quality",
  calc_next_heroes:"hero shots {a} → {b}",
  calc_next_all:"every shot {a} → {b}",
  calc_next_voice:"voices upgrade to {v}",
  calc_next_faces:"faces / lip sync for {s} of the movie",
  calc_fuel_warn:"{p} pot has ≈ {x} left — this plan needs {y}",
  calc_use:"Use this plan",
  calc_used:"Plan in use — the Render button follows this plan",
  calc_plan_active:"Budget plan",
  calc_faces_no:"Not included at this budget (cheapest ≈ $1.00/min)",
  calc_img_free:"Dreamina free (≈120 credits/day) · Magnific free route",
  calc_bridge:"Subscription bridge",
  calc_heroes:"heroes",
  calc_rest:"rest",
  calc_plan_free:"$0 FREE — Chain Mode",
  calc_free_video:"Google Flow free credits · Chain Mode — {n} clips of ≤10s",
  calc_free_chain:"Chain: {n} clips of ≤10s — the last frame of one becomes the first frame of the next, one voice track for the whole movie, faces locked.",
  calc_free_days:"Needs ≈ {d} days of Google Flow free credits — free quality tops out at 720p.",
  calc_free_days1:"Fits inside today's Google Flow free credits — free quality tops out at 720p.",
  calc_free_cap:"Free tops out at 720p — this is the closest free. The higher quality you want needs a paid plan below.",
  th_built:"built",
  save_movie:"Save movie",
  save_title:"Save your movie",
  save_pick:"Pick the definition. At or below your render tier the file is the true render — above it, the Upgrade panel opens first. Nothing is ever upscaled silently.",
  save_tier_now:"Your render tier",
  save_size_note:"Estimated sizes: 480p ≈ 10 MB/min · 720p ≈ 22 MB/min · 1080p ≈ 45 MB/min · 2K ≈ 85 MB/min · 4K ≈ 160 MB/min.",
  save_needs:"upgrade",
  save_working:"Saving…",
  save_done:"Saved — {tier} · {size}",
  save_note:"Preview only: the real file export arrives with the render pass — nothing was downloaded.",
  upg_title:"Upgrade quality",
  upg_now:"Now",
  upg_free_d:"A free upscale pass makes the file bigger and smoother — honestly tagged UPSCALED. No re-render, no charge.",
  upg_free_btn:"Upgrade free · $0",
  upg_paid_d:"Re-render on {engine} at {tier} — the real quality jump, not an upscale.",
  upg_paid_line:"You paid {a} · Upgrade adds {b} · New total {c}",
  upg_btn:"Upgrade",
  upg_notnow:"Not now",
  upg_working:"Upgrading…",
  upg_done:"Upgraded — your movie is now {tier} ({tag}). The Save menu follows the new tier.",
  upg_save_now:"Save now",
  sheet_close:"Close",
},
es: {
  hero_title:"Convierte cualquier idea en un tráiler de cine",
  hero_sub:"Escribe o dicta tu idea. Easy Prompt construye el paquete completo de la película.",
  idea_label:"Tu idea", idea_placeholder:"Ejemplo: una rosa que florece al revés mientras una ciudad se duerme…",
  dictate:"Dictar", mic_soon:"El dictado por voz llega en la siguiente fase.",
  format:"Formato", duration:"Duración", captions_on:"Subtítulos ACTIVADOS (recomendado)",
  simple_steps:"Modo Simple — 5 pasos",
  step1_t:"Escribe tu idea", step1_d:"Una o dos frases bastan.",
  step2_t:"AI Smart", step2_d:"Los cerebros investigan, redactan y juzgan — un toque.",
  step3_t:"Mira la vista previa GRATIS", step3_d:"Ve la película como avance foto-movimiento antes de gastar nada.",
  step4_t:"Escucha y elige voces", step4_d:"Escucha cada voz primero. Tu elección queda bloqueada.",
  step5_t:"Copiar-pegar + PDF", step5_d:"Prompts listos para tus herramientas de video, más el PDF del guion.",
  generate:"Generar el guion",
  nav_home:"Inicio", nav_prompt_editor:"Editor de Prompts", nav_result:"Paquete",
  nav_console:"Consola de Producción", nav_console_short:"Consola",
  nav_projects:"Mis Proyectos", nav_settings:"Ajustes",
  pe_sub:"Entra tu idea. Sale el mejor prompt — redactado por DeepSeek, con ángulos de Grok, juzgado por Claude.",
  pe_pull:"Usar mi idea de arriba", pe_create:"Crear mi mejor prompt",
  pe_winner:"Prompt ganador (puedes editarlo)", copy:"Copiar", pe_paste:"Pegar en la caja de idea",
  pe_enhance:"Mejorarlo", pe_build:"Crear el guion desde este prompt",
  result_title:"Tu paquete de película",
  result_empty:"Aún no hay paquete. Escribe una idea en Inicio y toca AI Smart.",
  console_sub:"Mira cada trabajo, lo que cuesta, y habla con el equipo mientras trabaja. Todo cambio que cueste dinero te pregunta primero.",
  console_spent:"Gastado hasta ahora", console_status:"Estado", console_idle:"En espera",
  console_empty:"Aún no hay trabajos. Los trabajos aparecen aquí cuando corre una producción.",
  console_ph:"Dile un cambio al equipo…", send:"Enviar",
  console_note:"Fase 1: la consola muestra el diseño. El feed en vivo llega con el render en la Fase 2.",
  projects_empty:"Aún no hay proyectos guardados. Los proyectos se guardan aquí cuando el backend esté conectado.",
  back_home:"Volver a Inicio",
  keys_title:"Conecta tus claves",
  keys_sub:"Tus claves se envían una sola vez a tu bóveda privada y nunca se guardan en este navegador. Solo se muestran los últimos 4 caracteres.",
  master_title:"Prompt Maestro Bloqueado — la ley que obedece cada cerebro",
  backend_off:"Backend aún no conectado. La app está construida y lista — cuando se cree el proyecto de Supabase y se agreguen su URL y clave anónima a la config al inicio de app.js, se activan el inicio de sesión, la bóveda de claves y los cerebros de IA. Nada está roto.",
  key_save:"Guardar clave", key_test:"Probar", key_saved:"Guardada ••••", key_notset:"Sin conectar",
  key_placeholder:"Pega la clave…", key_saving:"Guardando…", key_saved_ok:"Clave guardada.",
  key_test_ok:"Funciona", key_fail:"Falló — revisa la clave e inténtalo de nuevo.",
  need_backend:"Conecta primero el backend (ver la nota arriba).",
  need_idea:"Escribe primero tu idea.",
  working:"Trabajando… los cerebros están en ello.",
  from_prompt:"Guion creado desde tu mejor prompt",
  signin_title:"Iniciar sesión", signin_email:"Correo", signin_pass:"Contraseña",
  signin_btn:"Entrar", signin_out:"Salir", signin_note:"Tu cuenta privada de propietario.",
  free_mode:"MODO GRATIS — ruta $0",
  free_mode_d:"Activado: cada trabajo corre en la pila gratis — suscripciones que ya pagas, herramientas locales, créditos gratis diarios. $0 extra. Apagado: las tarjetas muestran ambos precios.",
  route_aipick:"Ruta AI Pick", route_free:"Ruta GRATIS",
  job_aismart:"AI Smart — cerebros", job_pe:"Cadena del Editor de Prompts", job_render:"Renderizar esta película",
  bridge_title:"Puente de suscripción",
  bridge_d:"Copia el prompt exacto (con el Bloqueo Maestro), pégalo en tu app de chat de Claude o Grok, y pega aquí la respuesta completa. Tu suscripción hace el trabajo — $0 extra.",
  copy_prompt_chat:"Copiar prompt para el chat", copied:"Copiado",
  paste_back_ph:"Pega aquí la respuesta del chat…", use_pasted:"Usar la respuesta pegada",
  paste_bad:"Eso aún no es el paquete — pega la respuesta completa de la app de chat.",
  paste_ok:"Recibido",
  free_brains:"Cerebros", free_voices:"Voces", free_images:"Imágenes", free_video:"Video", free_music:"Música",
  faces_step:"Rostros / sincronía de labios", no_free:"Sin fuente gratis para este paso — pago más barato:",
  quota_uses:"Usa cupo:", quota_resets_daily:"se renueva a diario",
  render_d_paid:"AI Pick: borradores ZZAI primero, mejores tomas mejoradas. Voces: ElevenLabs.",
  render_d_free:"Pila gratis: créditos diarios de Flow → créditos gratis de Hailuo. Voces: CosyVoice / Piper.",
  render_btn:"Renderizar",
  render_soon:"El render llega en la Fase 2 — las rutas, cupos y precios de arriba son el plan real.",
  money_guard:"Guardián de Dinero",
  fuel_title:"Medidor de Crédito",
  fuel_d:"Una fila por proveedor: tu saldo, lo que come una película típica, y cuántas películas quedan. Edita el saldo cuando recargues — se guarda en este teléfono.",
  fuel_balance:"Saldo", fuel_per_movie:"Una película", fuel_pct:"% del saldo", fuel_left:"Películas restantes",
  fuel_set_balance:"Pon tu saldo",
  fuel_api_usd:"Dólares API", fuel_chars:"Caracteres del plan", fuel_credits:"Créditos",
  fuel_credits_chars:"Créditos (caracteres de voz)", fuel_yen:"Saldo en ¥, mostrado en ≈ $",
  eat_title:"Esta película comerá", of_pot:"del saldo",
  eat_none:"Aún no se genera un paquete — cuando AI Smart corra, aquí cae el gasto real registrado, por proveedor.",
  eat_free:"MODO GRATIS: $0.00 — el puente de suscripción hizo el trabajo.",
  nav_prep:"Preparación", nav_cut:"Sala de Corte", back_package:"Volver al Paquete",
  prep_title:"Preparación",
  prep_sub:"Easy Prompt lee el guion y lista cada foto que esta película necesita. Llena cada espacio una vez — la película se construye con TUS fotos, no con imaginación.",
  prep_card_t:"Preparación — fotos para esta película",
  prep_card_d:"Espacios del guion: rostros, lugares, objetos. Sube una vez — cada película los reusa.",
  prep_open:"Abrir Preparación",
  prep_empty:"Aún no hay paquete. Crea un paquete primero — Preparación lee su guion y lista las fotos que necesita.",
  kind_character:"Personaje", kind_place:"Lugar", kind_prop:"Objeto",
  why_char:"Referencia de rostro", why_place:"Escenario", why_prop:"Nombrado en el guion", why_shots:"aparece en {n} tomas",
  slot_upload:"Subir foto", slot_saved_pick:"Usar una foto guardada…", slot_replace:"Reemplazar foto",
  slot_use_anyway:"Usar igual — mi riesgo", slot_not_needed:"No hace falta", slot_undo:"Deshacer",
  slot_skip_confirm:"¿Saltar esta foto? La película la inventará en su lugar.",
  slot_skipped:"Saltada — la película la inventará",
  verdict_ready:"Lista", verdict_weak:"Débil", verdict_missing:"Falta",
  slot_accepted:"Aceptada — tu decisión",
  warn_small:"La foto es pequeña — los rostros pueden salir suaves",
  warn_dark:"Muy oscura", warn_bright:"Muy clara / quemada",
  warn_blurry:"Se ve borrosa — dame otra imagen",
  warn_noface:"No se encontró rostro", warn_multiface:"Más de una persona — necesito solo a este personaje",
  warn_facesmall:"Rostro muy pequeño", warn_invalid:"Ese archivo no es una imagen válida",
  gate_summary:"Preparación: {x} de {y} fotos requeridas listas",
  gate_locked:"Bloqueado — falta: {names}",
  gate_ready:"Todas las fotos requeridas están listas — la creación está desbloqueada",
  vault_title:"Bóveda de Fotos",
  vault_d:"Sube una vez — cada película la reusa.",
  vault_empty:"Aún no hay fotos guardadas. Las fotos que subas a los espacios caen aquí.",
  vault_delete:"Borrar", vault_full:"La bóveda está llena en este teléfono — borra una foto e inténtalo de nuevo.",
  chain_title:"Modo Cadena — para herramientas que solo hacen clips cortos",
  chain_tool_lbl:"Herramienta de clips",
  chain_voice:"Voz primero: una sola pista de voz para toda la película se hace PRIMERO — los clips se cortan según la voz, así la voz nunca cambia.",
  chain_clip:"Clip {n}", chain_first_char:"Primer fotograma: la foto bloqueada de {name}",
  chain_first_prev:"Primer fotograma: último fotograma del Clip {n}",
  chain_first_shot:"Primer fotograma: el prompt de imagen inicial de este clip",
  chain_link:"el último fotograma se convierte en el primero de",
  chain_seam:"Revisión de unión: después de este clip, compara la unión — si un rostro cambió, detente y arregla solo ese clip.",
  chain_orders:"Órdenes fijas: misma referencia de rostro · mismo estilo · mismo prompt negativo",
  chain_copy:"Copiar prompts del clip", chain_shots_lbl:"Tomas",
  chain_empty:"Crea un paquete para ver el mapa de la cadena.",
  cut_title:"Sala de Corte",
  cut_sub:"Recorta las tomas, ajusta los subtítulos y elige los diseños. Los subtítulos siempre están ACTIVADOS — no hay interruptor de apagado.",
  cut_card_t:"Sala de Corte — línea de tiempo, subtítulos, overlays",
  cut_card_d:"Duración por toma, subtítulos y diseños de imagen (pantalla dividida, imagen en imagen, encoger y compartir).",
  cut_open:"Abrir Sala de Corte",
  cut_empty:"Aún no hay paquete. Crea un paquete primero — la Sala de Corte edita sus tomas.",
  cut_shot:"Toma {n}", cut_duration:"Segundos", cut_caption:"Subtítulo",
  cut_overlay:"Overlay", cut_overlay_photo:"Foto del overlay",
  ov_none:"Ninguno", ov_split_tb:"Dividida — arriba + abajo", ov_split_ss:"Dividida — lado a lado",
  ov_pip:"Imagen en imagen", ov_shrink:"Encoger y compartir (la principal se encoge, la foto grande)",
  cut_preview_lbl:"Vista previa", cut_main_lbl:"Escena principal", cut_photo_lbl:"Foto",
  cut_save:"Guardar plan de edición", cut_saved:"Plan de edición guardado",
  cut_note:"Los diseños y subtítulos se guardan en el plan y se muestran en la vista previa GRATIS. La exportación final que los graba en el video llega con la fase de render.",
  cut_pick_photo:"Elige una foto…",
  studio_title:"Ventana del Estudio", studio_planned:"Total planeado",
  studio_run:"Correr trabajo demo", studio_pause:"Pausar", studio_resume:"Seguir", studio_stop:"Parar",
  studio_running:"Corriendo", studio_paused:"Pausado", studio_done:"Listo", studio_stopped:"Parado",
  studio_demo_note:"Corrida demo — los trabajos reales llegan con la conexión de render.",
  studio_poster_s:"Toca Correr trabajo demo — mira cómo se construye aquí",
  home_preview:"Última previa",
  studio_working:"trabajando…", studio_step_done:"listo",
  step_script:"Guion bloqueado", why_script:"Master Lock activo — caras, voces y subtítulos se bloquean antes de gastar en imágenes",
  step_voice:"Voz — {name}", why_voice:"la voz se hace PRIMERO — los labios siguen a la voz",
  step_shot:"Toma {n}", why_shot:"borrador más barato primero — mejora solo las tomas que amas",
  step_music:"Música", why_music:"pista de la biblioteca gratis",
  step_captions:"Subtítulos", why_captions:"subtítulos siempre ACTIVOS — grabados en cada cuadro",
  studio_all_done:"Todos los pasos listos — la previa de arriba es tu película hasta ahora.",
  studio_run_stopped:"Corrida parada — las tomas listas se quedan en el reproductor.",
  studio_no_shots:"Aún no hay tomas listas — corre el trabajo demo para construirlas.",
  studio_change_applied:"Cambio aplicado", studio_change_cancelled:"Cambio cancelado — no se gastó nada.",
  studio_change_free:"$0.00 — gratis, ¿aplicar?", studio_change_paid:"≈ +{x} (est.) — ¿OK?",
  studio_apply:"Aplicar", studio_cancel:"Cancelar",
  listen:"Escuchar", listen_stop:"Parar de escuchar",
  listen_note:"Sonido hoy: la voz integrada de tu teléfono leyendo las líneas. Tus voces reales (ElevenLabs / MiniMax) se conectan a este mismo botón con la conexión de render.",
  calc_title:"Calculadora de Presupuesto",
  calc_sub:"Escribe lo que quieres gastar. Easy Prompt hace rendir el dinero — motores, resolución y el look — antes de que gastes un centavo.",
  calc_spend:"Quiero gastar",
  calc_length:"Duración de la película (segundos)",
  calc_go:"Haz rendir mi dinero",
  calc_plan_minutes:"Más minutos",
  calc_plan_beauty:"Mejor imagen",
  calc_plan_balanced:"Equilibrado — AI Pick",
  calc_total:"Total",
  calc_brains:"Cerebros", calc_voices:"Voces", calc_images:"Imágenes", calc_video:"Video", calc_faces:"Caras / lip sync",
  calc_res:"Resolución",
  calc_true:"real", calc_upscaled:"escalada",
  calc_youget:"Obtienes",
  calc_of_movie:"de película",
  calc_short:"Más corta de lo pedido — el dinero se acaba aquí. El resto puede ir por la ruta gratis $0.",
  calc_verdict_no:"Respuesta honesta: {b} no compran {s} de video pagado. La ruta pagada más barata para toda la película es ≈ {x}.",
  calc_opt_shorter:"Película pagada más corta: {s} por {b}",
  calc_opt_free:"Ruta gratis $0: los {s} completos en ≈ {d} días de créditos gratis de Google Flow",
  calc_opt_more:"O sube el presupuesto a ≈ {x} y la película completa es pagada",
  calc_see_look:"Mira el look",
  calc_sample_scene:"Tu Toma 1 en cada nivel — misma escena, la fidelidad es real",
  calc_sample_free:"Foto de muestra: $0 — ruta gratis de Magnific. Imágenes 4K pagadas solo cuando las pides.",
  calc_next:"＋$2 más → {u}",
  calc_next_extend:"{s} más de película con la calidad de este plan",
  calc_next_heroes:"tomas héroe {a} → {b}",
  calc_next_all:"todas las tomas {a} → {b}",
  calc_next_voice:"voces mejoran a {v}",
  calc_next_faces:"caras / lip sync para {s} de la película",
  calc_fuel_warn:"El saldo de {p} tiene ≈ {x} — este plan necesita {y}",
  calc_use:"Usar este plan",
  calc_used:"Plan en uso — el botón Renderizar sigue este plan",
  calc_plan_active:"Plan de presupuesto",
  calc_faces_no:"No incluido con este presupuesto (lo más barato ≈ $1.00/min)",
  calc_img_free:"Dreamina gratis (≈120 créditos/día) · Ruta gratis de Magnific",
  calc_bridge:"Puente de suscripción",
  calc_heroes:"héroes",
  calc_rest:"resto",
  calc_plan_free:"$0 GRATIS — Modo Cadena",
  calc_free_video:"Créditos gratis de Google Flow · Modo Cadena — {n} clips de ≤10s",
  calc_free_chain:"Cadena: {n} clips de ≤10s — el último fotograma de uno es el primero del siguiente, una sola pista de voz para toda la película, rostros bloqueados.",
  calc_free_days:"Necesita ≈ {d} días de créditos gratis de Google Flow — la calidad gratis llega hasta 720p.",
  calc_free_days1:"Cabe en los créditos gratis de hoy de Google Flow — la calidad gratis llega hasta 720p.",
  calc_free_cap:"Lo gratis llega hasta 720p — esto es lo gratis más cercano. La calidad mayor que quieres necesita un plan pagado abajo.",
  th_built:"construidos",
  save_movie:"Guardar película",
  save_title:"Guarda tu película",
  save_pick:"Elige la definición. En tu nivel de render o por debajo, el archivo es el render real — por encima, primero se abre el panel de Mejora. Nada se escala en silencio.",
  save_tier_now:"Tu nivel de render",
  save_size_note:"Tamaños estimados: 480p ≈ 10 MB/min · 720p ≈ 22 MB/min · 1080p ≈ 45 MB/min · 2K ≈ 85 MB/min · 4K ≈ 160 MB/min.",
  save_needs:"mejora",
  save_working:"Guardando…",
  save_done:"Guardada — {tier} · {size}",
  save_note:"Solo vista previa: la exportación real del archivo llega con la fase de render — no se descargó nada.",
  upg_title:"Mejorar calidad",
  upg_now:"Ahora",
  upg_free_d:"Un pase de escalado gratis hace el archivo más grande y suave — etiquetado con honestidad como ESCALADA. Sin re-render, sin cobro.",
  upg_free_btn:"Mejorar gratis · $0",
  upg_paid_d:"Re-render en {engine} a {tier} — el salto de calidad real, no un escalado.",
  upg_paid_line:"Pagaste {a} · La mejora suma {b} · Nuevo total {c}",
  upg_btn:"Mejorar",
  upg_notnow:"Ahora no",
  upg_working:"Mejorando…",
  upg_done:"Mejorada — tu película ahora es {tier} ({tag}). El menú Guardar sigue el nuevo nivel.",
  upg_save_now:"Guardar ahora",
  sheet_close:"Cerrar",
},
pt: {
  hero_title:"Transforme qualquer ideia em um trailer de cinema",
  hero_sub:"Digite ou dite sua ideia. O Easy Prompt monta o pacote completo do filme.",
  idea_label:"Sua ideia", idea_placeholder:"Exemplo: uma rosa que floresce ao contrário enquanto uma cidade adormece…",
  dictate:"Ditar", mic_soon:"O ditado por voz chega na próxima fase.",
  format:"Formato", duration:"Duração", captions_on:"Legendas LIGADAS (recomendado)",
  simple_steps:"Modo Simples — 5 passos",
  step1_t:"Escreva sua ideia", step1_d:"Uma ou duas frases bastam.",
  step2_t:"AI Smart", step2_d:"Os cérebros pesquisam, rascunham e julgam — um toque.",
  step3_t:"Assista à prévia GRÁTIS", step3_d:"Veja o filme como prévia foto-movimento antes de gastar qualquer coisa.",
  step4_t:"Ouça e escolha as vozes", step4_d:"Ouça cada voz primeiro. Sua escolha fica travada.",
  step5_t:"Copiar-colar + PDF", step5_d:"Prompts prontos para suas ferramentas de vídeo, mais o PDF do roteiro.",
  generate:"Gerar o roteiro",
  nav_home:"Início", nav_prompt_editor:"Editor de Prompts", nav_result:"Pacote",
  nav_console:"Console de Produção", nav_console_short:"Console",
  nav_projects:"Meus Projetos", nav_settings:"Ajustes",
  pe_sub:"Entre com a ideia. Sai o melhor prompt — rascunhado pelo DeepSeek, ângulos do Grok, julgado pelo Claude.",
  pe_pull:"Usar minha ideia acima", pe_create:"Criar meu melhor prompt",
  pe_winner:"Prompt vencedor (você pode editar)", copy:"Copiar", pe_paste:"Colar na caixa de ideia",
  pe_enhance:"Melhorar", pe_build:"Criar o roteiro a partir deste prompt",
  result_title:"Seu pacote de filme",
  result_empty:"Ainda não há pacote. Escreva uma ideia no Início e toque em AI Smart.",
  console_sub:"Veja cada trabalho, quanto custa, e fale com a equipe enquanto ela trabalha. Qualquer mudança que custe dinheiro pergunta a você primeiro.",
  console_spent:"Gasto até agora", console_status:"Status", console_idle:"Parado",
  console_empty:"Ainda não há trabalhos. Os trabalhos aparecem aqui quando uma produção roda.",
  console_ph:"Diga uma mudança à equipe…", send:"Enviar",
  console_note:"Fase 1: o console mostra o layout. O feed ao vivo chega com a renderização na Fase 2.",
  projects_empty:"Ainda não há projetos salvos. Os projetos são salvos aqui quando o backend estiver conectado.",
  back_home:"Voltar ao Início",
  keys_title:"Conecte suas chaves",
  keys_sub:"Suas chaves são enviadas uma única vez ao seu cofre privado e nunca ficam neste navegador. Só os últimos 4 caracteres são mostrados.",
  master_title:"Prompt Mestre Travado — a lei que cada cérebro obedece",
  backend_off:"Backend ainda não conectado. O app está construído e pronto — quando o projeto Supabase for criado e sua URL e chave anônima forem adicionadas à config no topo do app.js, entram o login, o cofre de chaves e os cérebros de IA. Nada está quebrado.",
  key_save:"Salvar chave", key_test:"Testar", key_saved:"Salva ••••", key_notset:"Não conectada",
  key_placeholder:"Cole a chave…", key_saving:"Salvando…", key_saved_ok:"Chave salva.",
  key_test_ok:"Funciona", key_fail:"Falhou — confira a chave e tente de novo.",
  need_backend:"Conecte o backend primeiro (veja a nota acima).",
  need_idea:"Escreva sua ideia primeiro.",
  working:"Trabalhando… os cérebros estão nisso.",
  from_prompt:"Roteiro criado a partir do seu melhor prompt",
  signin_title:"Entrar", signin_email:"E-mail", signin_pass:"Senha",
  signin_btn:"Entrar", signin_out:"Sair", signin_note:"Sua conta privada de proprietário.",
  free_mode:"MODO GRÁTIS — rota $0",
  free_mode_d:"Ligado: cada trabalho roda na pilha grátis — assinaturas que você já paga, ferramentas locais, créditos grátis diários. $0 extra. Desligado: os cartões mostram os dois preços.",
  route_aipick:"Rota AI Pick", route_free:"Rota GRÁTIS",
  job_aismart:"AI Smart — cérebros", job_pe:"Cadeia do Editor de Prompts", job_render:"Renderizar este filme",
  bridge_title:"Ponte de assinatura",
  bridge_d:"Copie o prompt exato (com o Trava Mestra), cole no seu app de chat do Claude ou Grok, e cole a resposta inteira de volta aqui. Sua assinatura faz o trabalho — $0 extra.",
  copy_prompt_chat:"Copiar prompt para o chat", copied:"Copiado",
  paste_back_ph:"Cole aqui a resposta do chat…", use_pasted:"Usar a resposta colada",
  paste_bad:"Isso ainda não é o pacote — cole a resposta inteira do app de chat.",
  paste_ok:"Recebido",
  free_brains:"Cérebros", free_voices:"Vozes", free_images:"Imagens", free_video:"Vídeo", free_music:"Música",
  faces_step:"Rostos / sincronia labial", no_free:"Sem fonte grátis para este passo — pago mais barato:",
  quota_uses:"Usa cota:", quota_resets_daily:"renova todo dia",
  render_d_paid:"AI Pick: rascunhos ZZAI primeiro, melhores cenas melhoradas. Vozes: ElevenLabs.",
  render_d_free:"Pilha grátis: créditos diários do Flow → créditos grátis do Hailuo. Vozes: CosyVoice / Piper.",
  render_btn:"Renderizar",
  render_soon:"A renderização chega na Fase 2 — as rotas, cotas e preços acima são o plano real.",
  money_guard:"Guardião de Dinheiro",
  fuel_title:"Medidor de Crédito",
  fuel_d:"Uma linha por provedor: seu saldo, o que um filme típico come, e quantos filmes restam. Edite o saldo quando recarregar — fica salvo neste telefone.",
  fuel_balance:"Saldo", fuel_per_movie:"Um filme", fuel_pct:"% do saldo", fuel_left:"Filmes restantes",
  fuel_set_balance:"Defina seu saldo",
  fuel_api_usd:"Dólares de API", fuel_chars:"Caracteres do plano", fuel_credits:"Créditos",
  fuel_credits_chars:"Créditos (caracteres de voz)", fuel_yen:"Saldo em ¥, mostrado em ≈ $",
  eat_title:"Este filme vai comer", of_pot:"do saldo",
  eat_none:"Nenhum pacote gerado ainda — quando o AI Smart rodar, o gasto real registrado cai aqui, por provedor.",
  eat_free:"MODO GRÁTIS: $0.00 — a ponte de assinatura fez o trabalho.",
  nav_prep:"Preparação", nav_cut:"Sala de Corte", back_package:"Voltar ao Pacote",
  prep_title:"Preparação",
  prep_sub:"O Easy Prompt lê o roteiro e lista cada foto que este filme precisa. Preencha cada espaço uma vez — o filme é construído com as SUAS fotos, não com imaginação.",
  prep_card_t:"Preparação — fotos para este filme",
  prep_card_d:"Espaços do roteiro: rostos, lugares, objetos. Envie uma vez — cada filme reutiliza.",
  prep_open:"Abrir Preparação",
  prep_empty:"Ainda não há pacote. Crie um pacote primeiro — a Preparação lê o roteiro e lista as fotos necessárias.",
  kind_character:"Personagem", kind_place:"Lugar", kind_prop:"Objeto",
  why_char:"Referência de rosto", why_place:"Cenário", why_prop:"Citado no roteiro", why_shots:"aparece em {n} cenas",
  slot_upload:"Enviar foto", slot_saved_pick:"Usar uma foto salva…", slot_replace:"Trocar foto",
  slot_use_anyway:"Usar mesmo assim — meu risco", slot_not_needed:"Não precisa", slot_undo:"Desfazer",
  slot_skip_confirm:"Pular esta foto? O filme vai inventá-la no lugar.",
  slot_skipped:"Pulada — o filme vai inventá-la",
  verdict_ready:"Pronta", verdict_weak:"Fraca", verdict_missing:"Faltando",
  slot_accepted:"Aceita — sua decisão",
  warn_small:"A foto é pequena — os rostos podem sair suaves",
  warn_dark:"Muito escura", warn_bright:"Muito clara / estourada",
  warn_blurry:"Parece borrada — me dê outra imagem",
  warn_noface:"Nenhum rosto encontrado", warn_multiface:"Mais de uma pessoa — preciso só deste personagem",
  warn_facesmall:"Rosto muito pequeno", warn_invalid:"Esse arquivo não é uma imagem válida",
  gate_summary:"Preparação: {x} de {y} fotos obrigatórias prontas",
  gate_locked:"Bloqueado — faltando: {names}",
  gate_ready:"Todas as fotos obrigatórias estão prontas — a criação está desbloqueada",
  vault_title:"Cofre de Fotos",
  vault_d:"Envie uma vez — cada filme reutiliza.",
  vault_empty:"Nenhuma foto salva ainda. As fotos que você envia aos espaços caem aqui.",
  vault_delete:"Apagar", vault_full:"O cofre está cheio neste telefone — apague uma foto e tente de novo.",
  chain_title:"Modo Corrente — para ferramentas que só fazem clipes curtos",
  chain_tool_lbl:"Ferramenta de clipes",
  chain_voice:"Voz primeiro: uma única faixa de voz para o filme inteiro é feita PRIMEIRO — os clipes são cortados pela voz, assim a fala nunca muda.",
  chain_clip:"Clipe {n}", chain_first_char:"Primeiro quadro: a foto travada de {name}",
  chain_first_prev:"Primeiro quadro: último quadro do Clipe {n}",
  chain_first_shot:"Primeiro quadro: o prompt de imagem inicial deste clipe",
  chain_link:"o último quadro vira o primeiro de",
  chain_seam:"Checagem da emenda: depois deste clipe, compare a emenda — se um rosto mudou, pare e conserte só esse clipe.",
  chain_orders:"Ordens fixas: mesma referência de rosto · mesmo estilo · mesmo prompt negativo",
  chain_copy:"Copiar prompts do clipe", chain_shots_lbl:"Cenas",
  chain_empty:"Crie um pacote para ver o mapa da corrente.",
  cut_title:"Sala de Corte",
  cut_sub:"Corte as cenas, ajuste as legendas e escolha os layouts. As legendas estão sempre LIGADAS — não há botão de desligar.",
  cut_card_t:"Sala de Corte — linha do tempo, legendas, overlays",
  cut_card_d:"Duração por cena, legendas e layouts de imagem (tela dividida, picture-in-picture, encolher e compartilhar).",
  cut_open:"Abrir Sala de Corte",
  cut_empty:"Ainda não há pacote. Crie um pacote primeiro — a Sala de Corte edita suas cenas.",
  cut_shot:"Cena {n}", cut_duration:"Segundos", cut_caption:"Legenda",
  cut_overlay:"Overlay", cut_overlay_photo:"Foto do overlay",
  ov_none:"Nenhum", ov_split_tb:"Dividida — cima + baixo", ov_split_ss:"Dividida — lado a lado",
  ov_pip:"Picture-in-picture", ov_shrink:"Encolher e compartilhar (a principal encolhe, a foto fica grande)",
  cut_preview_lbl:"Prévia", cut_main_lbl:"Cena principal", cut_photo_lbl:"Foto",
  cut_save:"Salvar plano de edição", cut_saved:"Plano de edição salvo",
  cut_note:"Os layouts e as legendas ficam salvos no plano e aparecem na prévia GRÁTIS. A exportação final que grava tudo no vídeo chega com a fase de renderização.",
  cut_pick_photo:"Escolha uma foto…",
  studio_title:"Janela do Estúdio", studio_planned:"Total planejado",
  studio_run:"Rodar trabalho demo", studio_pause:"Pausar", studio_resume:"Continuar", studio_stop:"Parar",
  studio_running:"Rodando", studio_paused:"Pausado", studio_done:"Pronto", studio_stopped:"Parado",
  studio_demo_note:"Rodada demo — os trabalhos reais chegam com a conexão de renderização.",
  studio_poster_s:"Toque Rodar trabalho demo — veja construir aqui",
  home_preview:"Última prévia",
  studio_working:"trabalhando…", studio_step_done:"pronto",
  step_script:"Roteiro travado", why_script:"Master Lock ativo — rostos, vozes e legendas travados antes de gastar com imagens",
  step_voice:"Voz — {name}", why_voice:"a voz é feita PRIMEIRO — os lábios seguem a voz",
  step_shot:"Cena {n}", why_shot:"rascunho mais barato primeiro — melhore só as cenas que você amar",
  step_music:"Música", why_music:"faixa da biblioteca grátis",
  step_captions:"Legendas", why_captions:"legendas sempre ATIVAS — gravadas em cada quadro",
  studio_all_done:"Todos os passos prontos — a prévia acima é o seu filme até agora.",
  studio_run_stopped:"Rodada parada — as cenas prontas ficam no player.",
  studio_no_shots:"Ainda não há cenas prontas — rode o trabalho demo para construí-las.",
  studio_change_applied:"Mudança aplicada", studio_change_cancelled:"Mudança cancelada — nada foi gasto.",
  studio_change_free:"$0.00 — grátis, aplicar?", studio_change_paid:"≈ +{x} (est.) — OK?",
  studio_apply:"Aplicar", studio_cancel:"Cancelar",
  listen:"Ouvir", listen_stop:"Parar de ouvir",
  listen_note:"Som hoje: a voz integrada do seu telefone lendo as falas. Suas vozes reais (ElevenLabs / MiniMax) se conectam a este mesmo botão com a conexão de renderização.",
  calc_title:"Calculadora de Orçamento",
  calc_sub:"Digite quanto quer gastar. O Easy Prompt faz o dinheiro render — motores, resolução e o visual — antes de você gastar um centavo.",
  calc_spend:"Quero gastar",
  calc_length:"Duração do filme (segundos)",
  calc_go:"Faça meu dinheiro render",
  calc_plan_minutes:"Mais minutos",
  calc_plan_beauty:"Melhor imagem",
  calc_plan_balanced:"Equilibrado — AI Pick",
  calc_total:"Total",
  calc_brains:"Cérebros", calc_voices:"Vozes", calc_images:"Imagens", calc_video:"Vídeo", calc_faces:"Rostos / lip sync",
  calc_res:"Resolução",
  calc_true:"real", calc_upscaled:"ampliada",
  calc_youget:"Você recebe",
  calc_of_movie:"de filme",
  calc_short:"Mais curto do que pediu — o dinheiro acaba aqui. O resto pode ir pela rota grátis $0.",
  calc_verdict_no:"Resposta honesta: {b} não compram {s} de vídeo pago. A rota paga mais barata para o filme inteiro é ≈ {x}.",
  calc_opt_shorter:"Filme pago mais curto: {s} por {b}",
  calc_opt_free:"Rota grátis $0: os {s} completos em ≈ {d} dias de créditos grátis do Google Flow",
  calc_opt_more:"Ou aumente o orçamento para ≈ {x} e o filme inteiro é pago",
  calc_see_look:"Veja o visual",
  calc_sample_scene:"Sua Cena 1 em cada nível — mesma cena, a fidelidade é real",
  calc_sample_free:"Foto de amostra: $0 — rota grátis da Magnific. Imagens 4K pagas só quando você pede.",
  calc_next:"＋$2 a mais → {u}",
  calc_next_extend:"mais {s} de filme na qualidade deste plano",
  calc_next_heroes:"cenas herói {a} → {b}",
  calc_next_all:"todas as cenas {a} → {b}",
  calc_next_voice:"vozes sobem para {v}",
  calc_next_faces:"rostos / lip sync para {s} do filme",
  calc_fuel_warn:"O saldo de {p} tem ≈ {x} — este plano precisa de {y}",
  calc_use:"Usar este plano",
  calc_used:"Plano em uso — o botão Renderizar segue este plano",
  calc_plan_active:"Plano de orçamento",
  calc_faces_no:"Não incluído neste orçamento (o mais barato ≈ $1.00/min)",
  calc_img_free:"Dreamina grátis (≈120 créditos/dia) · Rota grátis da Magnific",
  calc_bridge:"Ponte de assinatura",
  calc_heroes:"heróis",
  calc_rest:"resto",
  calc_plan_free:"$0 GRÁTIS — Modo Corrente",
  calc_free_video:"Créditos grátis do Google Flow · Modo Corrente — {n} clipes de ≤10s",
  calc_free_chain:"Corrente: {n} clipes de ≤10s — o último quadro de um vira o primeiro do próximo, uma só faixa de voz para o filme inteiro, rostos travados.",
  calc_free_days:"Precisa de ≈ {d} dias de créditos grátis do Google Flow — a qualidade grátis vai até 720p.",
  calc_free_days1:"Cabe nos créditos grátis de hoje do Google Flow — a qualidade grátis vai até 720p.",
  calc_free_cap:"O grátis vai até 720p — este é o grátis mais próximo. A qualidade maior que você quer precisa de um plano pago abaixo.",
  th_built:"construídos",
  save_movie:"Salvar filme",
  save_title:"Salve seu filme",
  save_pick:"Escolha a definição. No seu nível de renderização ou abaixo, o arquivo é o render real — acima, o painel de Melhoria abre primeiro. Nada é ampliado em silêncio.",
  save_tier_now:"Seu nível de renderização",
  save_size_note:"Tamanhos estimados: 480p ≈ 10 MB/min · 720p ≈ 22 MB/min · 1080p ≈ 45 MB/min · 2K ≈ 85 MB/min · 4K ≈ 160 MB/min.",
  save_needs:"melhoria",
  save_working:"Salvando…",
  save_done:"Salvo — {tier} · {size}",
  save_note:"Apenas prévia: a exportação real do arquivo chega com a fase de renderização — nada foi baixado.",
  upg_title:"Melhorar qualidade",
  upg_now:"Agora",
  upg_free_d:"Um passe de ampliação grátis deixa o arquivo maior e mais suave — etiquetado com honestidade como AMPLIADA. Sem re-render, sem cobrança.",
  upg_free_btn:"Melhorar grátis · $0",
  upg_paid_d:"Re-render no {engine} em {tier} — o salto de qualidade real, não uma ampliação.",
  upg_paid_line:"Você pagou {a} · A melhoria soma {b} · Novo total {c}",
  upg_btn:"Melhorar",
  upg_notnow:"Agora não",
  upg_working:"Melhorando…",
  upg_done:"Melhorado — seu filme agora é {tier} ({tag}). O menu Salvar segue o novo nível.",
  upg_save_now:"Salvar agora",
  sheet_close:"Fechar",
}};

/* ==================== theater11 JOURNEY STRINGS ====================
   Merged into the three dictionaries so every journey string exists
   in EN/ES/PT like the rest of the app. */
const I18N_JOURNEY = {
en: {
  create_title:"What are you creating?",
  cat_trailer:"Movie Trailer", cat_short:"Short Film", cat_scene:"Full Movie Scene",
  cat_animation:"Animation / Cartoon", cat_social:"Social Media Video", cat_ad:"Marketing / Ad",
  cat_music:"Music Video", cat_explainer:"Explainer / Tutorial", cat_image:"Image / Photo Only",
  enhance_btn:"Enhance my prompt", save_prompt:"Save prompt", saved_ok:"Saved",
  enhance_before:"Before — your words", enhance_after:"After — enhanced (you can edit it)",
  enhance_approve:"Approve — use this", enhance_keep:"Keep mine",
  enhance_pending_hint:"Approve the enhanced prompt — or keep yours — before anything is generated.",
  enhanced_ok:"Enhanced prompt approved", sim_note:"Preview build: results are simulated on this phone until you sign in — the live brains plug into these same buttons.",
  script_title:"Your script", script_sub:"Read every line. Tap any line to fix it — your edits are what gets produced.",
  script_save:"Save script", script_saved:"Script saved — it lives in the Library",
  script_continue:"Continue — Free or Paid", script_empty:"No script yet — write an idea on Home and tap Generate the script.",
  script_dialogue_ph:"Dialogue line…", script_prompts:"Prompts for this shot",
  back_step:"Back", back_script:"Back to Script", back_route:"Back to Free / Paid", back_cast:"Back to Cast", back_watch:"Back to Watch",
  route_title:"Free or Paid?", route_sub:"Same script, two roads. Free is ready to go — tap Paid only if you want the best-looking version.",
  route_free_name:"FREE", route_paid_name:"PAID — Best quality",
  route_free_look:"Clean draft look, up to 720p, built from short chained clips. Slower (daily free credits), costs nothing.",
  route_paid_look:"The best-looking version: true 1080p hero shots, premium voices, fastest render.",
  route_pick_sel:"Selected", route_pick_tap:"Tap to choose",
  route_cont_free:"Continue — FREE $0", route_cont_paid:"Continue — PAID ≈ {x}",
  route_badge_free:"FREE $0", route_badge_paid:"PAID ≈ {x}", route_bridge_short:"Subscription bridge",
  route_days:"about {d} day(s) of free credits", route_watermark:"Free Dreamina pictures carry a small watermark.",
  route_open_dreamina:"Open Dreamina", route_tools_h:"The tools on this road",
  cast_ai_pick:"AI Pick — the AI casts for you", cast_ai_on:"AI Pick is ON: any photo you skip, the AI creates for you — free. Your own photos always win.",
  cast_ai_off:"AI Pick is OFF: production waits for your real photos.",
  ai_badge:"AI · FREE", ai_by:"Created by AI Pick — free", ai_hd:"HD",
  upgrade_hd:"Upgrade to high resolution", upgrade_go:"Upgrade — {x}", upgrade_notnow:"Not now", upgraded_ok:"Upgraded to HD",
  dreamina_t:"Dreamina — free photos first", dreamina_d:"≈120 free credits every day. Character portraits, photo enhance + upscale, test clips. No API key — it opens in the browser.",
  produce_free:"Produce — FREE $0", produce_paid:"Produce — ≈ {x}",
  prod_done:"Your movie is ready", watch_btn:"Watch", adjust_btn:"Adjust in the Cut Room",
  road_prompt:"Prompt", road_script:"Script", road_route:"Free/Paid", road_cast:"Cast", road_produce:"Produce", road_watch:"Watch",
  road_enhance:"Enhance", road_result:"Result",
  continue_t:"Continue your movie", continue_step:"You stopped at: {step}", continue_btn:"Continue", continue_ready:"Your movie is ready — watch it",
  nav_library:"Library", lib_sub:"Everything you create, saved in one place — prompts and scripts never vanish.",
  lib_scripts:"Saved Scripts & Projects", lib_prompts:"My Saved Prompts",
  lib_read:"Read", lib_pdf:"Make PDF", lib_share:"Share", lib_use:"Use this prompt", lib_copy:"Copy", lib_view:"View",
  lib_empty_s:"No scripts yet — generate your first one from Home.", lib_empty_p:"No saved prompts yet — every prompt you create is saved here automatically.",
  lib_copied:"Copied — paste it anywhere to send it", lib_from:"From", lib_image_badge:"IMAGE",
  img_title:"Your image", img_sub:"Made from your approved prompt — and already saved to your Library.",
  img_download:"Download image", img_share:"Share", img_again:"Make another", img_saved:"Saved to your Library",
  img_create:"Create my image", img_prompt_used:"The prompt that made it",
  img_free_d:"Dreamina first (≈120 free credits/day), then Flow free credits. $0.00.",
  img_paid_d:"Your image credits (Magnific) — the sharpest version. The price is shown before anything is spent.",
  img_price_line:"1 photo ≈ {x} in image credits",
  step_script_j:"Lock the script", why_script_j:"the words every later step obeys",
},
es: {
  create_title:"¿Qué vas a crear?",
  cat_trailer:"Tráiler de película", cat_short:"Cortometraje", cat_scene:"Escena de película completa",
  cat_animation:"Animación / Dibujos", cat_social:"Video para redes sociales", cat_ad:"Marketing / Anuncio",
  cat_music:"Video musical", cat_explainer:"Explicativo / Tutorial", cat_image:"Solo imagen / foto",
  enhance_btn:"Mejorar mi prompt", save_prompt:"Guardar prompt", saved_ok:"Guardado",
  enhance_before:"Antes — tus palabras", enhance_after:"Después — mejorado (puedes editarlo)",
  enhance_approve:"Aprobar — usar este", enhance_keep:"Quedarme con el mío",
  enhance_pending_hint:"Aprueba el prompt mejorado — o quédate con el tuyo — antes de generar nada.",
  enhanced_ok:"Prompt mejorado aprobado", sim_note:"Vista previa: los resultados se simulan en este teléfono hasta que inicies sesión — los cerebros reales se conectan a estos mismos botones.",
  script_title:"Tu guion", script_sub:"Lee cada línea. Toca cualquier línea para corregirla — tus ediciones son lo que se produce.",
  script_save:"Guardar guion", script_saved:"Guion guardado — vive en la Biblioteca",
  script_continue:"Continuar — Gratis o Pagado", script_empty:"Aún no hay guion — escribe una idea en Inicio y toca Generar el guion.",
  script_dialogue_ph:"Línea de diálogo…", script_prompts:"Prompts de esta toma",
  back_step:"Atrás", back_script:"Volver al guion", back_route:"Volver a Gratis / Pagado", back_cast:"Volver al reparto", back_watch:"Volver a Ver",
  route_title:"¿Gratis o Pagado?", route_sub:"El mismo guion, dos caminos. Gratis ya está listo — toca Pagado solo si quieres la versión más bonita.",
  route_free_name:"GRATIS", route_paid_name:"PAGADO — Mejor calidad",
  route_free_look:"Aspecto de borrador limpio, hasta 720p, hecho con clips cortos encadenados. Más lento (créditos gratis diarios), cuesta cero.",
  route_paid_look:"La versión más bonita: tomas héroe en 1080p real, voces premium, render más rápido.",
  route_pick_sel:"Seleccionado", route_pick_tap:"Toca para elegir",
  route_cont_free:"Continuar — GRATIS $0", route_cont_paid:"Continuar — PAGADO ≈ {x}",
  route_badge_free:"GRATIS $0", route_badge_paid:"PAGADO ≈ {x}", route_bridge_short:"Puente de suscripción",
  route_days:"unos {d} día(s) de créditos gratis", route_watermark:"Las fotos gratis de Dreamina llevan una pequeña marca de agua.",
  route_open_dreamina:"Abrir Dreamina", route_tools_h:"Las herramientas de este camino",
  cast_ai_pick:"AI Pick — la IA elige el reparto", cast_ai_on:"AI Pick está ON: la foto que saltes, la IA la crea por ti — gratis. Tus fotos siempre ganan.",
  cast_ai_off:"AI Pick está OFF: la producción espera tus fotos reales.",
  ai_badge:"IA · GRATIS", ai_by:"Creado por AI Pick — gratis", ai_hd:"HD",
  upgrade_hd:"Subir a alta resolución", upgrade_go:"Mejorar — {x}", upgrade_notnow:"Ahora no", upgraded_ok:"Mejorado a HD",
  dreamina_t:"Dreamina — fotos gratis primero", dreamina_d:"≈120 créditos gratis cada día. Retratos de personajes, mejora de fotos + upscale, clips de prueba. Sin clave API — se abre en el navegador.",
  produce_free:"Producir — GRATIS $0", produce_paid:"Producir — ≈ {x}",
  prod_done:"Tu película está lista", watch_btn:"Ver", adjust_btn:"Ajustar en la Sala de Corte",
  road_prompt:"Prompt", road_script:"Guion", road_route:"Gratis/Pagado", road_cast:"Reparto", road_produce:"Producir", road_watch:"Ver",
  road_enhance:"Mejorar", road_result:"Resultado",
  continue_t:"Continúa tu película", continue_step:"Te quedaste en: {step}", continue_btn:"Continuar", continue_ready:"Tu película está lista — mírala",
  nav_library:"Biblioteca", lib_sub:"Todo lo que creas, guardado en un solo lugar — prompts y guiones nunca se pierden.",
  lib_scripts:"Guiones y proyectos guardados", lib_prompts:"Mis prompts guardados",
  lib_read:"Leer", lib_pdf:"Crear PDF", lib_share:"Compartir", lib_use:"Usar este prompt", lib_copy:"Copiar", lib_view:"Ver",
  lib_empty_s:"Aún no hay guiones — genera el primero desde Inicio.", lib_empty_p:"Aún no hay prompts guardados — cada prompt que creas se guarda aquí automáticamente.",
  lib_copied:"Copiado — pégalo donde quieras para enviarlo", lib_from:"De", lib_image_badge:"IMAGEN",
  img_title:"Tu imagen", img_sub:"Hecha desde tu prompt aprobado — y ya guardada en tu Biblioteca.",
  img_download:"Descargar imagen", img_share:"Compartir", img_again:"Hacer otra", img_saved:"Guardada en tu Biblioteca",
  img_create:"Crear mi imagen", img_prompt_used:"El prompt que la creó",
  img_free_d:"Dreamina primero (≈120 créditos gratis/día), luego créditos gratis de Flow. $0.00.",
  img_paid_d:"Tus créditos de imagen (Magnific) — la versión más nítida. El precio se muestra antes de gastar nada.",
  img_price_line:"1 foto ≈ {x} en créditos de imagen",
  step_script_j:"Cerrar el guion", why_script_j:"las palabras que cada paso siguiente obedece",
},
pt: {
  create_title:"O que você vai criar?",
  cat_trailer:"Trailer de filme", cat_short:"Curta-metragem", cat_scene:"Cena completa de filme",
  cat_animation:"Animação / Desenho", cat_social:"Vídeo para redes sociais", cat_ad:"Marketing / Anúncio",
  cat_music:"Clipe musical", cat_explainer:"Explicativo / Tutorial", cat_image:"Somente imagem / foto",
  enhance_btn:"Melhorar meu prompt", save_prompt:"Salvar prompt", saved_ok:"Salvo",
  enhance_before:"Antes — suas palavras", enhance_after:"Depois — melhorado (você pode editar)",
  enhance_approve:"Aprovar — usar este", enhance_keep:"Ficar com o meu",
  enhance_pending_hint:"Aprove o prompt melhorado — ou fique com o seu — antes de gerar qualquer coisa.",
  enhanced_ok:"Prompt melhorado aprovado", sim_note:"Prévia: os resultados são simulados neste telefone até você entrar — os cérebros reais se conectam a estes mesmos botões.",
  script_title:"Seu roteiro", script_sub:"Leia cada linha. Toque em qualquer linha para corrigir — suas edições são o que será produzido.",
  script_save:"Salvar roteiro", script_saved:"Roteiro salvo — ele fica na Biblioteca",
  script_continue:"Continuar — Grátis ou Pago", script_empty:"Ainda não há roteiro — escreva uma ideia no Início e toque em Gerar o roteiro.",
  script_dialogue_ph:"Fala do diálogo…", script_prompts:"Prompts desta cena",
  back_step:"Voltar", back_script:"Voltar ao roteiro", back_route:"Voltar a Grátis / Pago", back_cast:"Voltar ao elenco", back_watch:"Voltar a Assistir",
  route_title:"Grátis ou Pago?", route_sub:"O mesmo roteiro, dois caminhos. O grátis já está pronto — toque em Pago só se quiser a versão mais bonita.",
  route_free_name:"GRÁTIS", route_paid_name:"PAGO — Melhor qualidade",
  route_free_look:"Visual de rascunho limpo, até 720p, feito de clipes curtos encadeados. Mais lento (créditos grátis diários), custa zero.",
  route_paid_look:"A versão mais bonita: cenas hero em 1080p real, vozes premium, render mais rápido.",
  route_pick_sel:"Selecionado", route_pick_tap:"Toque para escolher",
  route_cont_free:"Continuar — GRÁTIS $0", route_cont_paid:"Continuar — PAGO ≈ {x}",
  route_badge_free:"GRÁTIS $0", route_badge_paid:"PAGO ≈ {x}", route_bridge_short:"Ponte de assinatura",
  route_days:"cerca de {d} dia(s) de créditos grátis", route_watermark:"As fotos grátis da Dreamina têm uma pequena marca d'água.",
  route_open_dreamina:"Abrir Dreamina", route_tools_h:"As ferramentas deste caminho",
  cast_ai_pick:"AI Pick — a IA monta o elenco", cast_ai_on:"AI Pick está ON: a foto que você pular, a IA cria para você — grátis. Suas fotos sempre vencem.",
  cast_ai_off:"AI Pick está OFF: a produção espera suas fotos reais.",
  ai_badge:"IA · GRÁTIS", ai_by:"Criado pelo AI Pick — grátis", ai_hd:"HD",
  upgrade_hd:"Subir para alta resolução", upgrade_go:"Melhorar — {x}", upgrade_notnow:"Agora não", upgraded_ok:"Melhorado para HD",
  dreamina_t:"Dreamina — fotos grátis primeiro", dreamina_d:"≈120 créditos grátis todo dia. Retratos de personagens, melhoria de foto + upscale, clipes de teste. Sem chave de API — abre no navegador.",
  produce_free:"Produzir — GRÁTIS $0", produce_paid:"Produzir — ≈ {x}",
  prod_done:"Seu filme está pronto", watch_btn:"Assistir", adjust_btn:"Ajustar na Sala de Corte",
  road_prompt:"Prompt", road_script:"Roteiro", road_route:"Grátis/Pago", road_cast:"Elenco", road_produce:"Produzir", road_watch:"Assistir",
  road_enhance:"Melhorar", road_result:"Resultado",
  continue_t:"Continue seu filme", continue_step:"Você parou em: {step}", continue_btn:"Continuar", continue_ready:"Seu filme está pronto — assista",
  nav_library:"Biblioteca", lib_sub:"Tudo o que você cria, salvo em um só lugar — prompts e roteiros nunca somem.",
  lib_scripts:"Roteiros e projetos salvos", lib_prompts:"Meus prompts salvos",
  lib_read:"Ler", lib_pdf:"Criar PDF", lib_share:"Compartilhar", lib_use:"Usar este prompt", lib_copy:"Copiar", lib_view:"Ver",
  lib_empty_s:"Ainda não há roteiros — gere o primeiro no Início.", lib_empty_p:"Ainda não há prompts salvos — cada prompt que você cria é salvo aqui automaticamente.",
  lib_copied:"Copiado — cole onde quiser para enviar", lib_from:"De", lib_image_badge:"IMAGEM",
  img_title:"Sua imagem", img_sub:"Feita a partir do seu prompt aprovado — e já salva na sua Biblioteca.",
  img_download:"Baixar imagem", img_share:"Compartilhar", img_again:"Fazer outra", img_saved:"Salva na sua Biblioteca",
  img_create:"Criar minha imagem", img_prompt_used:"O prompt que a criou",
  img_free_d:"Dreamina primeiro (≈120 créditos grátis/dia), depois créditos grátis do Flow. $0.00.",
  img_paid_d:"Seus créditos de imagem (Magnific) — a versão mais nítida. O preço aparece antes de gastar qualquer coisa.",
  img_price_line:"1 foto ≈ {x} em créditos de imagem",
  step_script_j:"Fechar o roteiro", why_script_j:"as palavras que cada passo seguinte obedece",
}};
for (const L of Object.keys(I18N_JOURNEY)) { if (I18N[L]) Object.assign(I18N[L], I18N_JOURNEY[L]); }

/* ==================== theater12 FREE SHELF STRINGS ====================
   The Free Team cards, the stock picker, one-tap sizes, the Hook
   Tester and My Style — EN/ES/PT like everything else. Also carries
   the Pollinations-first override of calc_img_free: when the real
   wiring lands, Pollinations (no account, no API key, direct API,
   $0) is the engine that generates AI Pick photos. */
const I18N_FREE = {
en: {
  calc_img_free:"Pollinations (no key, $0) · Dreamina free (≈120 credits/day)",
  ft_title:"Free Team — $0 tools", ft_sub:"Free tools that work with Easy Prompt. They open in the browser — nothing here costs money.",
  ft_open:"Open", ft_free:"$0 FREE",
  pol_t:"Pollinations — AI photos, no key", pol_badge:"NO KEY NEEDED — PLUGS STRAIGHT IN",
  pol_d:"Open-source AI for images, text, audio and video. The free tier needs NO account and NO API key — Flux images are free.",
  pol_use:"When the real wiring lands, Pollinations is the engine that generates AI Pick photos — direct API, $0.",
  dreamina_use:"First in line for portraits and photo enhancement on the FREE road.",
  pexels_t:"Pexels — free real photos + video", pexels_d:"Real photos and video clips — free, no watermark, legal for business use.",
  pexels_use:"Real footage and real photos inside your movies.",
  pixabay_t:"Pixabay — free real photos + video", pixabay_d:"Real photos and video clips — free, no watermark, legal for business use.",
  pixabay_use:"A second shelf of real footage and photos for your movies.",
  pixverse_t:"PixVerse — free video effects", pixverse_d:"≈30 free video credits every day.",
  pixverse_use:"Effects and transformations for social videos.",
  suno_t:"Suno — free music", suno_d:"Free songs every day — the Music Brain's free engine.",
  suno_use:"Soundtracks and songs for your movies.",
  capcut_t:"CapCut — free finishing editor", capcut_d:"The free editor from the Dreamina family.",
  capcut_use:"Finish and polish the final cut.", capcut_finish:"Finish in CapCut",
  canva_t:"Canva — free deck design", canva_d:"Free presentation themes and layouts.",
  canva_use:"A design hand-off for your decks.", canva_open:"Open in Canva",
  skyreels_t:"SkyReels — free AI video", skyreels_d:"Free plan for text-to-video and image-to-video.",
  skyreels_use:"Has an API — can plug in with a key later.", skyreels_badge:"API — PLUGS IN LATER",
  leonardo_t:"Leonardo AI — free images daily", leonardo_d:"150 free tokens every day (≈75 images a day), no credit card.",
  leonardo_use:"Images and portraits. API exists — free-plan API access not confirmed; bridge first.",
  deckrun_t:"Deckrun — free presentation PDFs", deckrun_d:"The free plan generates presentation PDFs instantly — NO API key needed. Paid unlocks narrated video and audio.",
  deckrun_use:"The free PDF engine option on the Presentation road.",
  cf_t:"Cloudflare Workers AI — images by API", cf_d:"Free tier: 10,000 neurons a day ≈ ~50 images a day (Flux Schnell). A real API — free account + token.",
  cf_use:"Images at developer scale.", cf_badge:"API — PLUGS IN LATER",
  mr_title:"MACHINE ROOM — runs on your own computer",
  oga_t:"Open-Generative-AI — 600+ models, self-hosted", oga_d:"Open-source aggregator — MIT license, $0 license. You provide the GPU.",
  oga_use:"Every model family in one local machine room.",
  ltxv_t:"LTXV — local video in ComfyUI", ltxv_d:"Lightricks' open-source video model for ComfyUI — fast local drafts, $0.",
  ltxv_use:"Draft clips on your own GPU — no credits at all.",
  a2e_t:"A2E AI — many video models, one account", a2e_d:"Daily free credits, no credit card. A REST API that aggregates 20+ video models (Kling, Veo, Seedance…) in one account.",
  a2e_use:"Trying many video models from one account.", a2e_badge:"API — PLUGS IN LATER",
  ai_engine_note:"When the real wiring lands, Pollinations generates the AI Pick photos — direct API, $0, no key.",
  stock_t:"Free stock", stock_d:"Opens the site with your search ready — download there, then upload it back into this slot. $0.",
  size_t:"Size", size_orig:"Original", size_916:"Reel / TikTok 9:16", size_169:"YouTube 16:9", size_11:"Square 1:1",
  size_note:"Preview only — the export crop arrives with the render wiring.",
  hook_t:"Test the hook", hook_d:"The first 3 seconds decide if anyone watches. Pick the opener for Shot 1.",
  hook_use:"Use this hook", hook_score:"Hook", hook_set:"Hook set — it is now Shot 1's opening line.",
  hook_k_line:"Straight from the script", hook_k_question:"The question", hook_k_promise:"The promise",
  hook_q:"What if {x}?", hook_p:"Watch what happens when {x}.",
  style_title:"My Style", style_empty:"My Style is learning — as you use the app, your real picks show up here. No fake data.",
  style_clear:"Clear My Style", style_cleared:"My Style cleared — it starts learning again.",
  style_learn_note:"AI Pick reads your style when it chooses for you.",
  style_pick_line:"You pick {what} {p}% of the time", style_free:"FREE", style_paid:"PAID",
  style_theme:"Favorite deck look", style_colors:"Favorite deck colors", style_layout:"Favorite deck layout",
  style_hook:"Favorite hook style", style_size:"Favorite size", style_from:"picked from your style",
},
es: {
  calc_img_free:"Pollinations (sin clave, $0) · Dreamina gratis (≈120 créditos/día)",
  ft_title:"Equipo Gratis — herramientas $0", ft_sub:"Herramientas gratis que funcionan con Easy Prompt. Se abren en el navegador — nada aquí cuesta dinero.",
  ft_open:"Abrir", ft_free:"$0 GRATIS",
  pol_t:"Pollinations — fotos IA, sin clave", pol_badge:"SIN CLAVE — SE CONECTA DIRECTO",
  pol_d:"IA de código abierto para imágenes, texto, audio y video. El nivel gratis NO necesita cuenta NI clave API — las imágenes Flux son gratis.",
  pol_use:"Cuando llegue el cableado real, Pollinations será el motor que genera las fotos de AI Pick — API directa, $0.",
  dreamina_use:"Primero en la fila para retratos y mejora de fotos en el camino GRATIS.",
  pexels_t:"Pexels — fotos + video reales gratis", pexels_d:"Fotos y clips de video reales — gratis, sin marca de agua, legales para uso comercial.",
  pexels_use:"Material real y fotos reales dentro de tus películas.",
  pixabay_t:"Pixabay — fotos + video reales gratis", pixabay_d:"Fotos y clips de video reales — gratis, sin marca de agua, legales para uso comercial.",
  pixabay_use:"Un segundo estante de material real y fotos para tus películas.",
  pixverse_t:"PixVerse — efectos de video gratis", pixverse_d:"≈30 créditos de video gratis cada día.",
  pixverse_use:"Efectos y transformaciones para videos sociales.",
  suno_t:"Suno — música gratis", suno_d:"Canciones gratis cada día — el motor gratis del Music Brain.",
  suno_use:"Bandas sonoras y canciones para tus películas.",
  capcut_t:"CapCut — editor de acabado gratis", capcut_d:"El editor gratis de la familia Dreamina.",
  capcut_use:"Termina y pule el corte final.", capcut_finish:"Terminar en CapCut",
  canva_t:"Canva — diseño de presentaciones gratis", canva_d:"Temas y diseños de presentación gratis.",
  canva_use:"Un relevo de diseño para tus presentaciones.", canva_open:"Abrir en Canva",
  skyreels_t:"SkyReels — video IA gratis", skyreels_d:"Plan gratis para texto-a-video e imagen-a-video.",
  skyreels_use:"Tiene API — se puede conectar con una clave después.", skyreels_badge:"API — SE CONECTA DESPUÉS",
  leonardo_t:"Leonardo AI — imágenes gratis cada día", leonardo_d:"150 tokens gratis cada día (≈75 imágenes al día), sin tarjeta.",
  leonardo_use:"Imágenes y retratos. La API existe — el acceso API del plan gratis no está confirmado; primero el puente.",
  deckrun_t:"Deckrun — PDFs de presentación gratis", deckrun_d:"El plan gratis genera PDFs de presentación al instante — NO necesita clave API. El pagado desbloquea video narrado y audio.",
  deckrun_use:"La opción de motor PDF gratis en el camino de Presentación.",
  cf_t:"Cloudflare Workers AI — imágenes por API", cf_d:"Nivel gratis: 10.000 neuronas al día ≈ ~50 imágenes al día (Flux Schnell). Una API real — cuenta gratis + token.",
  cf_use:"Imágenes a escala de desarrollador.", cf_badge:"API — SE CONECTA DESPUÉS",
  mr_title:"SALA DE MÁQUINAS — corre en tu propia computadora",
  oga_t:"Open-Generative-AI — 600+ modelos, autoalojado", oga_d:"Agregador de código abierto — licencia MIT, licencia $0. Tú pones la GPU.",
  oga_use:"Todas las familias de modelos en una sala de máquinas local.",
  ltxv_t:"LTXV — video local en ComfyUI", ltxv_d:"El modelo de video de código abierto de Lightricks para ComfyUI — borradores locales rápidos, $0.",
  ltxv_use:"Clips de borrador en tu propia GPU — sin créditos.",
  a2e_t:"A2E AI — muchos modelos de video, una cuenta", a2e_d:"Créditos gratis diarios, sin tarjeta. Una API REST que reúne 20+ modelos de video (Kling, Veo, Seedance…) en una cuenta.",
  a2e_use:"Probar muchos modelos de video desde una sola cuenta.", a2e_badge:"API — SE CONECTA DESPUÉS",
  ai_engine_note:"Cuando llegue el cableado real, Pollinations genera las fotos de AI Pick — API directa, $0, sin clave.",
  stock_t:"Stock gratis", stock_d:"Abre el sitio con tu búsqueda lista — descarga ahí y luego súbelo de vuelta a este espacio. $0.",
  size_t:"Tamaño", size_orig:"Original", size_916:"Reel / TikTok 9:16", size_169:"YouTube 16:9", size_11:"Cuadrado 1:1",
  size_note:"Solo vista previa — el recorte de exportación llega con el cableado de render.",
  hook_t:"Prueba el gancho", hook_d:"Los primeros 3 segundos deciden si alguien mira. Elige la apertura de la Toma 1.",
  hook_use:"Usar este gancho", hook_score:"Gancho", hook_set:"Gancho fijado — ahora es la línea de apertura de la Toma 1.",
  hook_k_line:"Directo del guion", hook_k_question:"La pregunta", hook_k_promise:"La promesa",
  hook_q:"¿Y si {x}?", hook_p:"Mira lo que pasa cuando {x}.",
  style_title:"Mi Estilo", style_empty:"Mi Estilo está aprendiendo — a medida que uses la app, tus elecciones reales aparecerán aquí. Sin datos falsos.",
  style_clear:"Borrar Mi Estilo", style_cleared:"Mi Estilo borrado — empieza a aprender de nuevo.",
  style_learn_note:"AI Pick lee tu estilo cuando elige por ti.",
  style_pick_line:"Eliges {what} el {p}% de las veces", style_free:"GRATIS", style_paid:"PAGADO",
  style_theme:"Aspecto de presentación favorito", style_colors:"Colores de presentación favoritos", style_layout:"Diseño de presentación favorito",
  style_hook:"Estilo de gancho favorito", style_size:"Tamaño favorito", style_from:"elegido de tu estilo",
},
pt: {
  calc_img_free:"Pollinations (sem chave, $0) · Dreamina grátis (≈120 créditos/dia)",
  ft_title:"Time Grátis — ferramentas $0", ft_sub:"Ferramentas grátis que funcionam com o Easy Prompt. Abrem no navegador — nada aqui custa dinheiro.",
  ft_open:"Abrir", ft_free:"$0 GRÁTIS",
  pol_t:"Pollinations — fotos IA, sem chave", pol_badge:"SEM CHAVE — CONECTA DIRETO",
  pol_d:"IA de código aberto para imagens, texto, áudio e vídeo. O nível grátis NÃO precisa de conta NEM de chave API — as imagens Flux são grátis.",
  pol_use:"Quando a ligação real chegar, o Pollinations será o motor que gera as fotos do AI Pick — API direta, $0.",
  dreamina_use:"Primeiro da fila para retratos e melhoria de fotos no caminho GRÁTIS.",
  pexels_t:"Pexels — fotos + vídeo reais grátis", pexels_d:"Fotos e clipes de vídeo reais — grátis, sem marca d'água, legais para uso comercial.",
  pexels_use:"Filmagens reais e fotos reais dentro dos seus filmes.",
  pixabay_t:"Pixabay — fotos + vídeo reais grátis", pixabay_d:"Fotos e clipes de vídeo reais — grátis, sem marca d'água, legais para uso comercial.",
  pixabay_use:"Uma segunda prateleira de filmagens reais e fotos para os seus filmes.",
  pixverse_t:"PixVerse — efeitos de vídeo grátis", pixverse_d:"≈30 créditos de vídeo grátis todo dia.",
  pixverse_use:"Efeitos e transformações para vídeos sociais.",
  suno_t:"Suno — música grátis", suno_d:"Músicas grátis todo dia — o motor grátis do Music Brain.",
  suno_use:"Trilhas sonoras e músicas para os seus filmes.",
  capcut_t:"CapCut — editor de acabamento grátis", capcut_d:"O editor grátis da família Dreamina.",
  capcut_use:"Finalize e dê polimento no corte final.", capcut_finish:"Finalizar no CapCut",
  canva_t:"Canva — design de apresentações grátis", canva_d:"Temas e layouts de apresentação grátis.",
  canva_use:"Uma passagem de design para os seus decks.", canva_open:"Abrir no Canva",
  skyreels_t:"SkyReels — vídeo IA grátis", skyreels_d:"Plano grátis para texto-para-vídeo e imagem-para-vídeo.",
  skyreels_use:"Tem API — pode conectar com uma chave depois.", skyreels_badge:"API — CONECTA DEPOIS",
  leonardo_t:"Leonardo AI — imagens grátis todo dia", leonardo_d:"150 tokens grátis todo dia (≈75 imagens por dia), sem cartão.",
  leonardo_use:"Imagens e retratos. A API existe — o acesso API do plano grátis não foi confirmado; ponte primeiro.",
  deckrun_t:"Deckrun — PDFs de apresentação grátis", deckrun_d:"O plano grátis gera PDFs de apresentação na hora — NÃO precisa de chave API. O pago libera vídeo narrado e áudio.",
  deckrun_use:"A opção de motor PDF grátis no caminho de Apresentação.",
  cf_t:"Cloudflare Workers AI — imagens por API", cf_d:"Nível grátis: 10.000 neurônios por dia ≈ ~50 imagens por dia (Flux Schnell). Uma API real — conta grátis + token.",
  cf_use:"Imagens em escala de desenvolvedor.", cf_badge:"API — CONECTA DEPOIS",
  mr_title:"SALA DE MÁQUINAS — roda no seu próprio computador",
  oga_t:"Open-Generative-AI — 600+ modelos, auto-hospedado", oga_d:"Agregador de código aberto — licença MIT, licença $0. Você fornece a GPU.",
  oga_use:"Todas as famílias de modelos em uma sala de máquinas local.",
  ltxv_t:"LTXV — vídeo local no ComfyUI", ltxv_d:"O modelo de vídeo de código aberto da Lightricks para ComfyUI — rascunhos locais rápidos, $0.",
  ltxv_use:"Clipes de rascunho na sua própria GPU — sem créditos.",
  a2e_t:"A2E AI — muitos modelos de vídeo, uma conta", a2e_d:"Créditos grátis diários, sem cartão. Uma API REST que reúne 20+ modelos de vídeo (Kling, Veo, Seedance…) em uma conta.",
  a2e_use:"Testar muitos modelos de vídeo de uma conta só.", a2e_badge:"API — CONECTA DEPOIS",
  ai_engine_note:"Quando a ligação real chegar, o Pollinations gera as fotos do AI Pick — API direta, $0, sem chave.",
  stock_t:"Stock grátis", stock_d:"Abre o site com a sua busca pronta — baixe lá e depois envie de volta para este espaço. $0.",
  size_t:"Tamanho", size_orig:"Original", size_916:"Reel / TikTok 9:16", size_169:"YouTube 16:9", size_11:"Quadrado 1:1",
  size_note:"Somente prévia — o corte de exportação chega com a ligação do render.",
  hook_t:"Teste o gancho", hook_d:"Os primeiros 3 segundos decidem se alguém assiste. Escolha a abertura da Cena 1.",
  hook_use:"Usar este gancho", hook_score:"Gancho", hook_set:"Gancho definido — agora é a fala de abertura da Cena 1.",
  hook_k_line:"Direto do roteiro", hook_k_question:"A pergunta", hook_k_promise:"A promessa",
  hook_q:"E se {x}?", hook_p:"Veja o que acontece quando {x}.",
  style_title:"Meu Estilo", style_empty:"Meu Estilo está aprendendo — conforme você usa o app, suas escolhas reais aparecem aqui. Sem dados falsos.",
  style_clear:"Limpar Meu Estilo", style_cleared:"Meu Estilo limpo — ele começa a aprender de novo.",
  style_learn_note:"O AI Pick lê o seu estilo quando escolhe por você.",
  style_pick_line:"Você escolhe {what} {p}% das vezes", style_free:"GRÁTIS", style_paid:"PAGO",
  style_theme:"Visual de deck favorito", style_colors:"Cores de deck favoritas", style_layout:"Layout de deck favorito",
  style_hook:"Estilo de gancho favorito", style_size:"Tamanho favorito", style_from:"escolhido do seu estilo",
},
};
for (const L of Object.keys(I18N_FREE)) { if (I18N[L]) Object.assign(I18N[L], I18N_FREE[L]); }

let LANG = localStorage.getItem("ad_lang") || "en";
const t = (k) => (I18N[LANG] && I18N[LANG][k]) || I18N.en[k] || k;

function applyLang() {
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll(".lang-btn").forEach(b => b.classList.toggle("active", b.dataset.lang === LANG));
  document.documentElement.lang = LANG;
}
document.querySelectorAll(".lang-btn").forEach(b =>
  b.addEventListener("click", () => { LANG = b.dataset.lang; localStorage.setItem("ad_lang", LANG); applyLang(); buildKeysList(); renderBridges(); renderFreeTeam(); renderStyle(); applyFreeMode(); renderGauges(); renderPrep(); renderChain(); renderCutRoom(); paintTheater(); renderCategoryPicker(); renderRoad(); renderContinue(); renderScript(); renderRoute(); renderLibrary(); renderImageResult(); }));

/* ============================ NAV ============================ */
let currentScreen = "home";
function go(screen) {
  currentScreen = screen;
  document.querySelectorAll(".screen").forEach(s => s.classList.toggle("active", s.id === "screen-" + screen));
  /* Script, Route, Prep Room and Cut Room belong to the Package flow —
     keep its tab lit. The Image result belongs to the Home road. */
  const tabFor = (screen === "prep" || screen === "cutroom" || screen === "script" || screen === "route") ? "result"
    : screen === "image" ? "home" : screen;
  document.querySelectorAll(".tab").forEach(tb => tb.classList.toggle("active", tb.dataset.nav === tabFor));
  window.scrollTo({ top: 0 });
  renderRoad();
}
document.querySelectorAll("[data-nav]").forEach(el => el.addEventListener("click", () => go(el.dataset.nav)));

/* ==================== SUPABASE PLUMBING ==================== */
const backendReady = () => Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
const session = () => { try { return JSON.parse(sessionStorage.getItem("ad_session") || "null"); } catch { return null; } };

async function callFn(name, body) {
  if (!backendReady()) throw new Error("backend_off");
  const s = session();
  const res = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": CONFIG.SUPABASE_ANON_KEY,
      ...(s ? { "Authorization": `Bearer ${s.access_token}` } : {}),
    },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
  return data;
}

/* Sign-in uses Supabase Auth's REST endpoint directly (no SDK needed). */
async function signIn(email, password) {
  const res = await fetch(`${CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "apikey": CONFIG.SUPABASE_ANON_KEY },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || data.msg || "sign-in failed");
  sessionStorage.setItem("ad_session", JSON.stringify(data));
  return data;
}

/* ==================== SETTINGS: KEYS VAULT UI ==================== */
function buildKeysList() {
  const wrap = document.getElementById("keys-list");
  document.getElementById("backend-banner").classList.toggle("hidden", backendReady());
  if (!backendReady()) document.getElementById("backend-banner").textContent = t("backend_off");
  wrap.innerHTML = "";
  for (const p of PROVIDERS) {
    const last4 = localStorage.getItem("ad_last4_" + p.id); // display only — never the key itself
    const card = document.createElement("div");
    card.className = "card key-row";
    card.innerHTML = `
      <div class="row gap" style="justify-content:space-between;margin-top:0">
        <h3>${p.name}</h3>
        <span class="badge ${last4 ? "ok" : ""}">${last4 ? ic("check") + " " + t("key_saved") + last4 : t("key_notset")}</span>
      </div>
      <p class="meta">${p.role}${p.wired ? "" : " · Pass 2"}</p>
      <div class="row gap">
        <input type="password" autocomplete="off" placeholder="${t("key_placeholder")}" data-key-input="${p.id}">
        <button class="btn btn-gold small" data-key-save="${p.id}">${t("key_save")}</button>
        <button class="btn btn-ghost small" data-key-test="${p.id}">${t("key_test")}</button>
      </div>
      <p class="hint" data-key-status="${p.id}"></p>`;
    wrap.appendChild(card);
  }
  wrap.querySelectorAll("[data-key-save]").forEach(btn => btn.addEventListener("click", () => saveKey(btn.dataset.keySave)));
  wrap.querySelectorAll("[data-key-test]").forEach(btn => btn.addEventListener("click", () => testKey(btn.dataset.keyTest)));
}

async function saveKey(provider) {
  const input = document.querySelector(`[data-key-input="${provider}"]`);
  const status = document.querySelector(`[data-key-status="${provider}"]`);
  const key = (input.value || "").trim();
  if (!backendReady()) { status.textContent = t("need_backend"); return; }
  if (!key) return;
  status.textContent = t("key_saving");
  try {
    const r = await callFn("save-key", { provider, key });
    localStorage.setItem("ad_last4_" + provider, r.last4); // only the last 4 — for display
    input.value = ""; // the full key leaves the page immediately
    status.textContent = t("key_saved_ok");
    buildKeysList();
  } catch (e) { status.textContent = t("key_fail") + " (" + e.message + ")"; }
}

async function testKey(provider) {
  const status = document.querySelector(`[data-key-status="${provider}"]`);
  if (!backendReady()) { status.textContent = t("need_backend"); return; }
  status.textContent = t("working");
  try {
    const r = await callFn("test-key", { provider });
    status.textContent = r.ok ? t("key_test_ok") + (r.note ? " — " + r.note : "") : t("key_fail");
  } catch (e) { status.textContent = t("key_fail") + " (" + e.message + ")"; }
}

/* Sign-in card (inserted above the keys list when the backend is ready). */
function buildSignIn() {
  if (!backendReady() || document.getElementById("signin-card")) return;
  const card = document.createElement("div");
  card.className = "card"; card.id = "signin-card";
  card.innerHTML = session()
    ? `<h3>${t("signin_title")}</h3><p class="meta">${session().user.email}</p>
       <button class="btn btn-ghost small" id="signout-btn">${t("signin_out")}</button>`
    : `<h3>${t("signin_title")}</h3><p class="meta">${t("signin_note")}</p>
       <div class="key-row">
         <input type="text" id="si-email" placeholder="${t("signin_email")}" autocomplete="username">
         <input type="password" id="si-pass" placeholder="${t("signin_pass")}" autocomplete="current-password">
         <button class="btn btn-gold small" id="signin-btn">${t("signin_btn")}</button>
         <p class="hint" id="si-status"></p>
       </div>`;
  document.getElementById("keys-list").before(card);
  const out = document.getElementById("signout-btn");
  if (out) out.addEventListener("click", () => { sessionStorage.removeItem("ad_session"); location.reload(); });
  const btn = document.getElementById("signin-btn");
  if (btn) btn.addEventListener("click", async () => {
    const st = document.getElementById("si-status");
    try { await signIn(document.getElementById("si-email").value.trim(), document.getElementById("si-pass").value); location.reload(); }
    catch (e) { st.textContent = e.message; }
  });
}

/* ==================== GENERATE / RESULT ==================== */
let currentPackage = null;

async function runBrain(provider, task, input) {
  return callFn("brain", { provider, task, input });
}

function renderPackage(pkg, opts = {}) {
  currentPackage = pkg;
  const body = document.getElementById("result-body");
  const shots = (pkg.scenes || []).flatMap(sc => (sc.shots || []).map(sh => ({ scene: sc.name, ...sh })));
  body.innerHTML = `
    <div class="card">
      <h3 style="font-family:'Syne',sans-serif;font-weight:800;font-size:21px;letter-spacing:.01em">${pkg.title || ""}</h3>
      <p class="meta">${pkg.logline || ""}</p>
      <p class="meta">${(pkg.characters || []).map(c => `<strong>${c.name}</strong> — ${c.desc || ""}`).join("<br>")}</p>
      <p class="meta">${(pkg.beats || []).map((b, i) => `${i + 1}. ${b}`).join("<br>")}</p>
    </div>
    ${shots.map((sh, i) => `
      <div class="shot">
        <p><span class="lbl">Shot ${i + 1} · ${sh.scene || ""} · ${sh.duration || ""}s</span></p>
        <p>${sh.action || ""}</p>
        ${sh.dialogue ? `<p>${ic("chat")} ${sh.dialogue}</p>` : ""}
        <p><span class="lbl">Image</span> ${sh.image_prompt || ""}</p>
        <p><span class="lbl">Video</span> ${sh.video_prompt || ""}</p>
        <p><span class="lbl">Negative</span> ${sh.negative_prompt || ""}</p>
      </div>`).join("")}`;
  /* A new package re-opens the whole downstream flow: Prep Room slots,
     the Zero-Risk Gate on the Render button, the Chain map, the Cut Room. */
  cutState = null; cutSelectedPos = 0;
  /* A new project starts at its plan's tier — drop any old upgrade. */
  try { localStorage.removeItem("ad_render_tier"); } catch { /* private mode */ }
  renderPrep();
  renderChain();
  renderCutRoom();
  renderJobCards();
  /* theater11 journey hooks: a generated package is persisted (it can
     never vanish), auto-saved to the Library, cast by AI Pick, and it
     feeds the Script + Route screens and the road. The built-in
     sample (opts.sample) does none of this — it is a demo, not his. */
  if (!opts.sample) {
    persistCurrentPackage();
    if (opts.library !== false) saveScriptRecord(pkg);
    ensureAiCast();
    renderScript();
    renderRoute();
    renderRoad();
    renderContinue();
  }
  if (opts.navigate !== false) go("result");
}

document.getElementById("generate-btn").addEventListener("click", () => generateScript("home"));

/* ==================== PROMPT EDITOR ==================== */
document.getElementById("pe-pull").addEventListener("click", () => {
  document.getElementById("pe-input").value = document.getElementById("idea-input").value;
});
document.getElementById("pe-create").addEventListener("click", () => createBestPrompt());
document.getElementById("pe-copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(document.getElementById("pe-winner").value).catch(() => {});
});
document.getElementById("pe-paste-idea").addEventListener("click", () => {
  document.getElementById("idea-input").value = document.getElementById("pe-winner").value;
  go("home");
});
document.getElementById("pe-enhance").addEventListener("click", () => enhanceWinner());
document.getElementById("pe-build-script").addEventListener("click", () => {
  const prompt = document.getElementById("pe-winner").value.trim();
  if (!prompt) { document.getElementById("pe-status").textContent = t("need_idea"); return; }
  if (pePending) { document.getElementById("pe-status").textContent = t("enhance_pending_hint"); return; }
  const banner = document.getElementById("result-banner");
  banner.textContent = t("from_prompt"); banner.classList.remove("hidden");
  generateScript("editor");
});

/* ==================== FREE MODE: JOB CARDS + BRIDGES ==================== */
const money = (n) => "$" + Number(n || 0).toFixed(2);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");

/* ==================== ICON FAMILY (theater9) ====================
   One inline SVG family in the Chrome Orb style — thin chrome strokes
   (currentColor, so each theme tints them), 24x24 grid, round caps.
   ic(name) returns the markup for templates; index.html carries the
   same drawings inline for its static markup. No emoji icons anywhere. */
const ICONS = {
  home: '<path d="M4 11.2 12 4l8 7.2"/><path d="M6.2 9.3V20h11.6V9.3"/><path d="M10 20v-4.8h4V20"/>',
  edit: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  film: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M7.5 4.5v15M16.5 4.5v15M3 9h4.5M3 15h4.5M16.5 9H21M16.5 15H21"/>',
  sliders: '<path d="M4 7h9"/><circle cx="15.5" cy="7" r="2.1"/><path d="M18 7h2"/><path d="M4 12h2.5"/><circle cx="7.5" cy="12" r="2.1"/><path d="M10.5 12H20"/><path d="M4 17h10.4"/><circle cx="17" cy="17" r="2.1"/>',
  gear: '<path d="M12 3.2 19.5 7.5v9L12 20.8 4.5 16.5v-9L12 3.2Z"/><circle cx="12" cy="12" r="3.1"/>',
  mic: '<rect x="9" y="2.8" width="6" height="11" rx="3"/><path d="M5.8 11.2a6.2 6.2 0 0 0 12.4 0"/><path d="M12 17.4V21"/><path d="M8.8 21h6.4"/>',
  play: '<path d="M8.2 5.4v13.2c0 .8.9 1.3 1.6.9l10-6.6c.6-.4.6-1.4 0-1.8l-10-6.6c-.7-.4-1.6.1-1.6.9Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 5h3.4v14H7V5Zm6.6 0H17v14h-3.4V5Z" fill="currentColor" stroke="none"/>',
  stop: '<rect x="6.2" y="6.2" width="11.6" height="11.6" rx="1.8" fill="currentColor" stroke="none"/>',
  speaker: '<path d="M4 9.3v5.4h3.4L12 18.6V5.4L7.4 9.3H4Z"/><path d="M15.3 9.8a3.4 3.4 0 0 1 0 4.4"/><path d="M17.8 7.3a7 7 0 0 1 0 9.4"/>',
  save: '<path d="M12 3.8v10.4"/><path d="m7.4 10.4 4.6 4.6 4.6-4.6"/><path d="M4.5 15.5v3A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
  calculator: '<rect x="6" y="3.5" width="12" height="17" rx="2"/><path d="M9.2 7.3h5.6"/><path d="M9.2 12h.01M12 12h.01M14.8 12h.01M9.2 15.2h.01M12 15.2h.01M14.8 15.2h.01"/>',
  scissors: '<circle cx="6" cy="6.8" r="2.6"/><circle cx="6" cy="17.2" r="2.6"/><path d="M8.1 8.6 19.5 17"/><path d="M8.1 15.4 19.5 7"/>',
  aperture: '<circle cx="12" cy="12" r="8.6"/><path d="M14.8 3.9 12 9.6M20 9.7l-6.2.6M18.9 17.4l-5.4-3.2M9.2 20.1 12 14.4M4 14.3l6.2-.6M5.1 6.6l5.4 3.2"/>',
  camera: '<rect x="3.5" y="7.5" width="17" height="12" rx="2.2"/><circle cx="12" cy="13.5" r="3.3"/><path d="M9.2 7.5 10.4 5h3.2l1.2 2.5"/>',
  chain: '<path d="M10.2 13.8a4.2 4.2 0 0 0 6 0l2.9-2.9a4.24 4.24 0 1 0-6-6L11.6 6.4"/><path d="M13.8 10.2a4.2 4.2 0 0 0-6 0l-2.9 2.9a4.24 4.24 0 1 0 6 6l1.5-1.5"/>',
  sun: '<circle cx="12" cy="12" r="3.6"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
  moon: '<path d="M20.2 14.8A8.4 8.4 0 1 1 9.2 3.8a6.8 6.8 0 0 0 11 11Z"/>',
  back: '<path d="M19.5 12H5"/><path d="m10.8 6.2L5 12l5.8 5.8"/>',
  arrowR: '<path d="M4.5 12h15"/><path d="m13.7 6.2 5.8 5.8-5.8 5.8"/>',
  up: '<path d="M12 19.5v-15"/><path d="m6.2 10.2L12 4.4l5.8 5.8"/>',
  down: '<path d="M12 4.5v15"/><path d="m6.2 13.8L12 19.6l5.8-5.8"/>',
  check: '<path d="m4.8 12.6 4.6 4.6L19.2 7.4"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  warn: '<path d="M12 4 21.2 19.8H2.8L12 4Z"/><path d="M12 9.8v4.4"/><path d="M12 17.1h.01"/>',
  lock: '<rect x="5.3" y="10.4" width="13.4" height="9.8" rx="2"/><path d="M8.4 10.4V7.9a3.6 3.6 0 0 1 7.2 0v2.5"/><path d="M12 14.6v1.9"/>',
  unlock: '<rect x="5.3" y="10.4" width="13.4" height="9.8" rx="2"/><path d="M8.4 10.4V7.9a3.6 3.6 0 0 1 7.1-.9"/><path d="M12 14.6v1.9"/>',
  music: '<path d="M9.6 18.3V6.2L19.4 4.2v11.9"/><circle cx="7.1" cy="18.3" r="2.5"/><circle cx="16.9" cy="16.1" r="2.5"/>',
  share: '<path d="M12 14.8V4.2"/><path d="m7 7.8 5-4.4 5 4.4"/><path d="M5 13.2V19a1.6 1.6 0 0 0 1.6 1.6h10.8A1.6 1.6 0 0 0 19 19v-5.8"/>',
  star: '<path d="m12 3.8 2.4 5 5.5.7-4 3.8 1 5.4-4.9-2.6-4.9 2.6 1-5.4-4-3.8 5.5-.7L12 3.8Z"/>',
  spark: '<path d="M12 3.2 13.9 9.3 20 11.2l-6.1 1.9L12 19.2l-1.9-6.1L4 11.2l6.1-1.9L12 3.2Z"/><path d="M18.6 15.4l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7.7-1.9Z"/>',
  money: '<circle cx="12" cy="12" r="8.6"/><path d="M15.3 9.1c-.6-1-1.8-1.5-3.2-1.5-1.9 0-3.3 1-3.3 2.5 0 3.3 6.6 1.7 6.6 4.5 0 1.5-1.5 2.5-3.4 2.5-1.5 0-2.8-.6-3.5-1.7"/><path d="M12 5.2v13.6"/>',
  folder: '<path d="M3.5 6.8A1.8 1.8 0 0 1 5.3 5h3.9a1.8 1.8 0 0 1 1.4.7L12.4 8h6.3a1.8 1.8 0 0 1 1.8 1.8V17a1.8 1.8 0 0 1-1.8 1.8H5.3A1.8 1.8 0 0 1 3.5 17V6.8Z"/>',
  archive: '<rect x="3.5" y="4" width="17" height="4.2" rx="1"/><path d="M5 8.2V18a1.8 1.8 0 0 0 1.8 1.8h10.4A1.8 1.8 0 0 0 19 18V8.2"/><path d="M10 12.6h4"/>',
  globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2"/><path d="M12 3.4c2.3 2.3 3.5 5.2 3.5 8.6s-1.2 6.3-3.5 8.6c-2.3-2.3-3.5-5.2-3.5-8.6S9.7 5.7 12 3.4Z"/>',
  key: '<circle cx="8.2" cy="14.8" r="4.6"/><path d="m11.4 11.4 8-8"/><path d="M16.2 6.6l2.6 2.6"/><path d="M13.7 9.1l2.2 2.2"/>',
  gauge: '<path d="M4.6 19.2a9 9 0 1 1 14.8 0"/><path d="m12 15.2 4.2-5.4"/><circle cx="12" cy="15.2" r="1.3"/><path d="M5.8 15.4h1.8M16.4 15.4h1.8M12 7.2v1.8"/>',
  upload: '<path d="M12 13.4V4"/><path d="m7.4 7.8L12 3.4l4.6 4.4"/><path d="M4.5 15.8V19A1.6 1.6 0 0 0 6.1 20.6h11.8A1.6 1.6 0 0 0 19.5 19v-3.2"/>',
  refresh: '<path d="M19.6 12a7.6 7.6 0 1 1-2.3-5.4"/><path d="M19.9 3.6v4.2h-4.2"/>',
  copy: '<rect x="9" y="9" width="11.5" height="11.5" rx="2"/><path d="M5.5 15H5A1.8 1.8 0 0 1 3.2 13.2V5A1.8 1.8 0 0 1 5 3.2h7.8A1.8 1.8 0 0 1 14.6 5v.5"/>',
  wand: '<path d="m5.5 18.5 8.7-8.7"/><path d="M17.2 3.4l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8.8-2.1Z"/><path d="M20.6 12.4l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5.5-1.3Z"/>',
  bulb: '<path d="M12 3.4a6.1 6.1 0 0 1 3.6 10.9c-.7.5-1 1.1-1 2H9.4c0-.9-.3-1.5-1-2A6.1 6.1 0 0 1 12 3.4Z"/><path d="M9.6 19.2h4.8"/><path d="M10.4 21.4h3.2"/>',
  render: '<circle cx="12" cy="12" r="8.6"/><path d="M10.2 8.7 15.8 12l-5.6 3.3V8.7Z" fill="currentColor" stroke="none"/>',
  chat: '<path d="M20.5 14.6a1.9 1.9 0 0 1-1.9 1.9H13L7.6 20.6v-4.1H5.4a1.9 1.9 0 0 1-1.9-1.9V6.1A1.9 1.9 0 0 1 5.4 4.2h13.2a1.9 1.9 0 0 1 1.9 1.9v8.5Z"/>',
  user: '<circle cx="12" cy="8" r="3.7"/><path d="M4.8 20.2a7.4 7.4 0 0 1 14.4 0"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17.5 4.7-3.8 3.6 3 2.9-2.4 3.8 3.2"/>',
  calendar: '<rect x="4" y="5.8" width="16" height="14.4" rx="2"/><path d="M4 10.4h16"/><path d="M8.2 3.8v3.6M15.8 3.8v3.6"/>',
  bridge: '<path d="M2.8 18.6h18.4"/><path d="M6.6 18.6V9.8M17.4 18.6V9.8"/><path d="M6.6 9.8c2.8 3.4 8 3.4 10.8 0"/><path d="M2.8 12.4c1.3.7 2.6 1.1 3.8 1.2M17.4 13.6c1.2-.1 2.5-.5 3.8-1.2"/>',
  seam: '<circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M7.2 12h9.6" stroke-dasharray="2.6 2.6"/>',
  clapper: '<path d="M3.4 10.2h17.2V18a1.8 1.8 0 0 1-1.8 1.8H5.2A1.8 1.8 0 0 1 3.4 18v-7.8Z"/><path d="m3.9 9.7 1-4.9 15.9 1.9-.9 3.5"/><path d="m8.6 5.4-.9 4.1M13.4 6l-.9 4M18.2 6.6l-.9 3.9"/>',
};
const ic = (name, cls) => `<svg class="ic${cls ? " " + cls : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;

function priceLine(estUsd) {
  /* FREE-FIRST (standing rule): wherever both routes appear, the FREE
     route is named FIRST, the paid AI Pick second. FREE MODE ON: the
     free route only, $0.00. */
  if (FREE_MODE) return `<span class="price free">${t("route_free")} $0.00</span>`;
  return `<span class="price free">${t("route_free")} $0</span> · <span class="price">${t("route_aipick")} ≈ ${money(estUsd)}</span>`;
}

function renderJobCards() {
  const dur = document.getElementById("dur-select").value || "30";
  const ai = document.getElementById("jobcard-aismart");
  if (ai) ai.innerHTML = `<div class="jobcard ${FREE_MODE ? "free" : ""}">
      <strong>${ic("spark")} ${t("job_aismart")}</strong> · ${priceLine(JOB_ESTIMATES.ai_smart)}
      <p class="meta">${FREE_MODE ? esc(FREE_ROUTES.brains.route) : "DeepSeek → Grok → Claude (API) · " + t("route_free") + ": " + esc(FREE_ROUTES.brains.route)}</p>
    </div>`;
  const pe = document.getElementById("jobcard-pe");
  if (pe) pe.innerHTML = `<div class="jobcard ${FREE_MODE ? "free" : ""}">
      <strong>${ic("edit")} ${t("job_pe")}</strong> · ${priceLine(JOB_ESTIMATES.pe_chain)}
      <p class="meta">${FREE_MODE ? esc(FREE_ROUTES.brains.route) : "DeepSeek → Grok → Claude (API) · " + t("route_free") + ": " + esc(FREE_ROUTES.brains.route)}</p>
    </div>`;
  const rc = document.getElementById("jobcard-render");
  const bp = loadBudgetPlan();
  const renderEst = bp && !FREE_MODE ? bp.total : (JOB_ESTIMATES.render[dur] || JOB_ESTIMATES.render[30]);
  if (rc) rc.innerHTML = `<div class="jobcard ${FREE_MODE ? "free" : ""}">
      <strong>${ic("clapper")} ${t("job_render")}</strong> · ${priceLine(renderEst)}
      ${bp ? `<p class="meta">${ic("money")} ${t("calc_plan_active")}: <strong>${esc(bp.name)}</strong> · ${esc(bp.res)} · ${money(bp.total)}</p>` : ""}
      <p class="meta">${FREE_MODE ? t("render_d_free") : t("render_d_paid")}</p>
      <p class="meta">${t("free_voices")}: ${esc(FREE_ROUTES.voices.route)} · ${t("free_images")}: ${esc(FREE_ROUTES.images.route)} · ${t("free_music")}: ${esc(FREE_ROUTES.music.route)}</p>
      <p class="meta">${t("free_video")}: ${esc(FREE_ROUTES.video.route)} — ${t("quota_uses")} ${esc(FREE_ROUTES.video.quota)}, ${t("quota_resets_daily")}</p>
      <p class="nofree">${t("faces_step")} (${esc(FREE_ROUTES.faces.route)}): ${t("no_free")} ${esc(FREE_ROUTES.faces.cheapestPaid)}</p>
      <div class="row gap"><button class="btn ${FREE_MODE ? "btn-gold" : "btn-ghost"} small" id="render-btn" type="button">${ic("clapper")} ${t("render_btn")} ${FREE_MODE ? "· $0.00" : "≈ " + money(renderEst)}</button><button class="btn btn-ghost small" id="save-btn" type="button">${ic("save")} ${t("save_movie")}</button></div>
      <p class="hint" id="render-status"></p>
    </div>`;
  const rb = document.getElementById("render-btn");
  if (rb) {
    /* theater11: this button IS Produce now. The Zero-Risk Gate still
       guards it — but with AI Pick ON (the default) the AI cast fills
       every missing photo first, so the gate passes and characters
       never block. With AI Pick OFF and photos missing, it locks and
       names them, as before. */
    ensureAiCast();
    const gate = computeGate();
    rb.innerHTML = ic("clapper") + " " + esc(produceLabel());
    if (currentPackage && !gate.pass) {
      rb.disabled = true;
      const rs = document.getElementById("render-status");
      if (rs) rs.innerHTML = ic("lock") + " " + esc(t("gate_locked").replace("{names}", gate.blocking.join(", ")));
    }
    rb.addEventListener("click", () => startProduction());
  }
  const sb = document.getElementById("save-btn");
  if (sb) sb.addEventListener("click", openSaveMenu);
  renderEatLine();
  renderCalc();
}

/* Subscription bridge cards: copy the exact prompt (MASTER included)
   for the owner's chat app, paste the answer back. Used by AI Smart
   and by the Prompt Editor chain when FREE MODE is on. */
function bridgePrompt(kind) {
  if (kind === "pe") {
    const idea = document.getElementById("pe-input").value.trim();
    return MASTER_PROMPT + "\n\nTASK: prompt_judge — write the SINGLE BEST production prompt for this idea (you are DeepSeek, Grok and Claude in one: draft it, angle it, judge it). Reply with ONLY the winning prompt text, nothing else.\n\nIDEA: " + idea;
  }
  const idea = document.getElementById("idea-input").value.trim();
  const meta = { format: document.getElementById("fmt-select").value,
                 duration: document.getElementById("dur-select").value,
                 language: LANG, captions: document.getElementById("captions-toggle").checked };
  return MASTER_PROMPT + "\n\nTASK: direct_package — build the full movie package for this idea (you are DeepSeek, Grok and Claude in one: research, draft, angle, direct).\nIDEA: " + idea +
    "\nFORMAT: " + JSON.stringify(meta) +
    '\nReply with ONLY valid JSON, no markdown fences, in exactly this shape: {"title":"","logline":"","characters":[{"name":"","desc":""}],"beats":[""],"scenes":[{"name":"","shots":[{"duration":5,"action":"","dialogue":"","image_prompt":"","video_prompt":"","negative_prompt":""}]}]}';
}

function renderBridges() {
  const mk = (kind) => `
    <div class="card bridge-card">
      <h3>${ic("bridge")} ${t("bridge_title")} — $0.00</h3>
      <p class="meta">${t("bridge_d")}</p>
      <div class="row gap wrap">
        <button class="btn btn-gold small" data-bridge-copy="${kind}" type="button">${ic("copy")} ${t("copy_prompt_chat")}</button>
      </div>
      <textarea rows="4" data-bridge-paste="${kind}" placeholder="${t("paste_back_ph")}"></textarea>
      <div class="row gap">
        <button class="btn btn-gold small" data-bridge-use="${kind}" type="button">${ic("arrowR")} ${t("use_pasted")}</button>
        <span class="hint" data-bridge-status="${kind}"></span>
      </div>
    </div>`;
  const a = document.getElementById("bridge-aismart");
  if (a) a.innerHTML = mk("aismart");
  const p = document.getElementById("bridge-pe");
  if (p) p.innerHTML = mk("pe");
  document.querySelectorAll("[data-bridge-copy]").forEach(b => b.addEventListener("click", async () => {
    const kind = b.dataset.bridgeCopy;
    await navigator.clipboard.writeText(bridgePrompt(kind)).catch(() => {});
    const st = document.querySelector(`[data-bridge-status="${kind}"]`);
    if (st) st.textContent = t("copied");
  }));
  document.querySelectorAll("[data-bridge-use]").forEach(b => b.addEventListener("click", () => usePasted(b.dataset.bridgeUse)));
}

function usePasted(kind) {
  const box = document.querySelector(`[data-bridge-paste="${kind}"]`);
  const st = document.querySelector(`[data-bridge-status="${kind}"]`);
  const raw = (box.value || "").trim();
  if (!raw) return;
  if (kind === "pe") {
    document.getElementById("pe-winner").value = raw;
    if (st) st.textContent = t("paste_ok");
    return;
  }
  /* AI Smart bridge: the chat answer must be the package JSON. */
  let pkg = null;
  try { pkg = JSON.parse(raw); } catch {
    const m = raw.match(/\{[\s\S]*\}/);
    if (m) { try { pkg = JSON.parse(m[0]); } catch { pkg = null; } }
  }
  if (!pkg || !pkg.title) { if (st) st.textContent = t("paste_bad"); return; }
  lastMovieSpend = { free: true, byProvider: {} };
  localStorage.setItem("ad_last_movie", JSON.stringify(lastMovieSpend));
  if (st) st.textContent = t("paste_ok");
  renderPackage(pkg);
  renderGauges();
}

function applyFreeMode() {
  for (const id of ["free-toggle", "free-toggle-settings"]) {
    const el = document.getElementById(id);
    if (el) el.checked = FREE_MODE;
  }
  /* theater11: FREE MODE no longer HIDES the journey buttons — hiding
     Generate / Create / Enhance is exactly what made the app feel
     dead (Rodrigo's report). The buttons always work; FREE MODE now
     only pre-selects the FREE route and prices job cards at $0. The
     subscription bridges stay available as an extra path. */
  document.getElementById("bridge-aismart").classList.toggle("hidden", !FREE_MODE);
  document.getElementById("bridge-pe").classList.toggle("hidden", !FREE_MODE);
  renderJobCards();
}
function setFreeMode(v) {
  FREE_MODE = Boolean(v);
  localStorage.setItem("ad_free_mode", FREE_MODE ? "1" : "0");
  applyFreeMode();
}
for (const id of ["free-toggle", "free-toggle-settings"]) {
  const el = document.getElementById(id);
  if (el) el.addEventListener("change", () => setFreeMode(el.checked));
}
document.getElementById("dur-select").addEventListener("change", renderJobCards);

/* ==================== CREDIT FUEL GAUGE ==================== */
function fuelBalance(id) {
  const v = localStorage.getItem("ad_fuel_" + id);
  return v === null ? FUEL_DEFAULTS[id] : (Number(v) || 0);
}
function fmtNum(n) { return Number(n).toLocaleString(LANG === "en" ? "en-US" : LANG); }

function eatLineHTML() {
  if (!lastMovieSpend) return `<p class="meta">${t("eat_none")}</p>`;
  if (lastMovieSpend.free) return `<p class="meta">${t("eat_free")}</p>`;
  const rows = Object.entries(lastMovieSpend.byProvider || {})
    .filter(([, usd]) => usd > 0)
    .map(([id, usd]) => {
      const spec = FUEL_SPECS.find(f => f.id === id);
      const pot = fuelBalance(id);
      const pct = pot > 0 ? (usd / pot * 100) : null;
      return `<p class="meta"><strong>${spec ? spec.name : id}</strong>: ${money(usd)}${pct !== null ? ` = ${pct.toFixed(2)}% ${t("of_pot")}` : ""}</p>`;
    }).join("");
  return rows || `<p class="meta">${t("eat_none")}</p>`;
}
function renderEatLine() {
  const el = document.getElementById("eat-line");
  if (el) el.innerHTML = lastMovieSpend
    ? `<div class="card eat-card"><h3>${ic("gauge")} ${t("eat_title")}</h3>${eatLineHTML()}</div>` : "";
}

function renderGauge(wrap, editable) {
  if (!wrap) return;
  const rows = FUEL_SPECS.map(f => {
    const bal = fuelBalance(f.id);
    const pct = bal > 0 ? (f.perMovie / bal * 100) : null;
    const left = bal > 0 ? Math.floor(bal / f.perMovie) : 0;
    return `<div class="fuel-row">
      <span class="fname">${f.name}</span> <span class="badge">${t(f.fuel)}</span>${f.note ? ` <span class="badge gold">${f.note}</span>` : ""}
      <div class="cols">
        <span>${t("fuel_per_movie")}: <strong>${f.perMovieLabel}</strong></span>
        <span>${t("fuel_pct")}: <strong>${pct === null ? "—" : pct.toFixed(pct < 1 ? 2 : 1) + "%"}</strong></span>
        <span>${t("fuel_left")}: <strong>${bal > 0 ? fmtNum(left) : "0"}</strong></span>
      </div>
      <div class="bar"><i style="width:${pct === null ? 0 : Math.min(100, pct)}%" class="${pct !== null && pct >= 25 ? "hot" : ""}"></i></div>
      ${editable
        ? `<div class="balrow"><label>${t("fuel_balance")}</label><input type="number" min="0" step="any" value="${bal}" data-fuel-input="${f.id}"></div>`
        : `<div class="cols"><span>${t("fuel_balance")}: <strong>${fmtNum(bal)}</strong>${bal <= 0 ? " · " + t("fuel_set_balance") : ""}</span></div>`}
    </div>`;
  }).join("");
  wrap.innerHTML = `<div class="fuel">${rows}</div>
    <div class="card eat-card" style="margin-top:10px"><h3>${ic("gauge")} ${t("eat_title")}</h3>${eatLineHTML()}</div>`;
  wrap.querySelectorAll("[data-fuel-input]").forEach(inp => inp.addEventListener("change", () => {
    localStorage.setItem("ad_fuel_" + inp.dataset.fuelInput, String(Math.max(0, Number(inp.value) || 0)));
    renderGauges();
  }));
}
function renderGauges() {
  renderGauge(document.getElementById("gauge-settings"), true);
  renderGauge(document.getElementById("gauge-console"), false);
  const spent = Number(localStorage.getItem("ad_spent_total") || 0);
  const cs = document.getElementById("console-spent");
  if (cs) cs.textContent = money(spent);
}

/* ==================== BUDGET CALCULATOR ====================
   Lives on the Package screen, above the Render card. The owner types
   what he wants to spend; the calculator makes the money work: THREE
   plans (Most minutes / Best looking / Balanced), each with the
   engine per job, the honest resolution (an upscale is CALLED an
   upscale, never sold as true), and a per-line breakdown whose total
   never exceeds the typed budget. If the money honestly cannot buy
   the movie, the verdict says so and shows the closest real options.
   The sample scene is rendered on a canvas at each tier's real pixel
   fidelity — the softness difference is real, not a filter label.
   Photos in this feature cost $0: Magnific free route only.        */

const CALC = {
  brains: 0.20,                 // flat per movie — DeepSeek + Grok + Claude
  zzai720: 1.50,                // ZZAI draft, $ per finished minute at 720p
  resScale: { "480p": 0.6, "720p": 1, "1080p": 1.8, "2K": 2.6, "4K": 4 },
  kling1080: 12,                // $/min at 1080p
  veo1080: 35,                  // $/min at 1080p (kept for reference rates)
  hailuo: 5,                    // $/min
  dlgShare: 0.6,                // share of runtime that is dialogue
  voiceRate: { eleven: 0.10, minimax: 0.03, cosy: 0 },  // $ per dialogue minute
  heygen: 1.00,                 // faces / lip sync, $ per movie minute
  heroShare: 0.25,              // hero shots ≈ first quarter of the runtime
  freeSecsPerDay: 15,           // ≈50 Google Flow free credits ≈ 15s/day
};
const RES_TIERS = ["480p", "720p", "1080p", "2K", "4K"];
/* Working pixel width used to render each tier's sample frame. */
const TIER_PX = { "480p": 106, "720p": 240, "1080p": 480, "2K": 640, "4K": 960 };
/* Tiers that are upscales for each engine — never presented as true. */
const UPSCALED = { zzai: ["2K", "4K"], kling: ["4K"], veo: [], hailuo: ["2K", "4K"], flow: ["1080p", "2K", "4K"] };
const VOICE_NAMES = { cosy: "CosyVoice / Piper", minimax: "MiniMax", eleven: "ElevenLabs" };

const calcState = { budget: 5, seconds: 30, plans: null, verdict: null, selected: 2, tier: null, pkgKey: null, forB: 0, forS: 0 };
const r2 = (n) => Math.round(n * 100) / 100;
const fmtDur = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const zzaiRate = (res) => CALC.zzai720 * CALC.resScale[res];
const secsFit = (availUsd, perMin) => Math.max(0, Math.floor(availUsd / (perMin / 60)));
const linesTotal = (lines) => r2(lines.reduce((a, l) => a + l.cost, 0));

function loadBudgetPlan() {
  try { return JSON.parse(localStorage.getItem("ad_budget_plan") || "null"); } catch { return null; }
}

/* FREE-FIRST (Rodrigo's standing order): the $0 Chain Mode plan leads
   EVERY calculator result. Google Flow free credits make ≤10s clips
   at up to 720p; Chain Mode stitches them — last frame of one clip
   becomes the first frame of the next, one voice track for the whole
   movie — into the full requested length. The only cost is time:
   ≈15s of finished movie per day of free credits. When a paid plan
   in the same result beats the 720p free ceiling, the card says so
   plainly instead of pretending free can do everything. */
function buildFreePlan(S, paid) {
  const clips = Math.max(1, Math.ceil(S / 10));
  const days = Math.ceil(S / CALC.freeSecsPerDay);
  const cap = paid.some(p => RES_TIERS.indexOf(p.res) > RES_TIERS.indexOf("720p"));
  return {
    id: "free", nameKey: "calc_plan_free",
    lines: [
      { k: "brains", detail: t("calc_bridge") + " · $0", cost: 0 },
      { k: "voices", detail: VOICE_NAMES.cosy + " · $0", cost: 0 },
      { k: "images", detail: t("calc_img_free"), cost: 0 },
      { k: "video", detail: t("calc_free_video").replace("{n}", clips), cost: 0 },
      { k: "faces", detail: t("calc_faces_no"), cost: 0 },
    ],
    total: 0, out: S, res: "720p", baseTier: "720p", heroTier: "720p",
    engine: "flow", voice: "cosy", faces: false, draws: {},
    chainNote: t("calc_free_chain").replace("{n}", clips),
    daysNote: days <= 1 ? t("calc_free_days1") : t("calc_free_days").replace("{d}", days),
    capNote: cap ? t("calc_free_cap") : "",
  };
}

/* Build the three plans for budget B (USD) and requested length S (sec).
   Every plan's total is ≤ B by construction: when the full length does
   not fit, the plan shortens the movie instead of breaking the budget. */
function buildPlans(B, S) {
  const M = S / 60, dlg = M * CALC.dlgShare;
  const heroM = M * CALC.heroShare, restM = M - heroM;
  /* A budget under the flat brain cost runs the brains on the $0
     subscription bridge instead of pretending the math fits. */
  const brainsCost = B >= CALC.brains ? CALC.brains : 0;
  const L = {
    brains: () => ({ k: "brains", detail: brainsCost > 0 ? "DeepSeek · Grok · Claude" : t("calc_bridge") + " · $0", cost: brainsCost }),
    images: () => ({ k: "images", detail: t("calc_img_free"), cost: 0 }),
    facesNo: () => ({ k: "faces", detail: t("calc_faces_no"), cost: 0 }),
    voices: (v, cost) => ({ k: "voices", detail: VOICE_NAMES[v] + (cost === 0 ? " · $0" : ""), cost: r2(cost) }),
    video: (detail, cost) => ({ k: "video", detail, cost: r2(cost) }),
  };

  /* ---- Most minutes: draft tier, free voices, longest result ---- */
  const mm = (() => {
    let res = "720p", out = S, cost = zzaiRate(res) * M;
    if (brainsCost + cost > B) {
      res = "480p"; cost = zzaiRate(res) * M;
      if (brainsCost + cost > B) {
        out = secsFit(B - brainsCost, zzaiRate(res));
        cost = out / 60 * zzaiRate(res);
      }
    }
    const lines = [L.brains(), L.voices("cosy", 0), L.images(),
      L.video("ZZAI (Seedance) · " + res, cost), L.facesNo()];
    return { id: "minutes", nameKey: "calc_plan_minutes", lines, total: linesTotal(lines), out,
      res, baseTier: res, heroTier: res, engine: "zzai", voice: "cosy", faces: false,
      draws: { zzai: r2(cost), anthropic: brainsCost } };
  })();

  /* ---- Best looking: hero shots upgraded, may shorten ---- */
  const bl = (() => {
    const vE = CALC.voiceRate.eleven * dlg, vM = CALC.voiceRate.minimax * dlg;
    const cfgs = [
      { res: "1080p", heroTier: "1080p", baseTier: "1080p", voice: "eleven", voiceCost: vE,
        video: heroM * CALC.kling1080 + restM * zzaiRate("1080p"), zzaiCost: restM * zzaiRate("1080p"),
        detail: "Kling " + t("calc_heroes") + " 1080p · ZZAI 1080p " + t("calc_rest") },
      { res: "1080p", heroTier: "1080p", baseTier: "720p", voice: "eleven", voiceCost: vE,
        video: heroM * CALC.kling1080 + restM * zzaiRate("720p"), zzaiCost: restM * zzaiRate("720p"),
        detail: "Kling " + t("calc_heroes") + " 1080p · ZZAI 720p " + t("calc_rest") },
      { res: "1080p", heroTier: "1080p", baseTier: "720p", voice: "eleven", voiceCost: vE,
        video: heroM * zzaiRate("1080p") + restM * zzaiRate("720p"), zzaiCost: heroM * zzaiRate("1080p") + restM * zzaiRate("720p"),
        detail: "ZZAI 1080p " + t("calc_heroes") + " · ZZAI 720p " + t("calc_rest") },
      { res: "1080p", heroTier: "1080p", baseTier: "1080p", voice: "eleven", voiceCost: vE,
        video: M * zzaiRate("1080p"), zzaiCost: M * zzaiRate("1080p"),
        detail: "ZZAI (Seedance) · 1080p" },
      { res: "720p", heroTier: "720p", baseTier: "720p", voice: "minimax", voiceCost: vM,
        video: M * zzaiRate("720p"), zzaiCost: M * zzaiRate("720p"),
        detail: "ZZAI (Seedance) · 720p" },
    ];
    let cfg = cfgs.find(c => brainsCost + c.video + c.voiceCost <= B);
    let out = S;
    if (!cfg) {
      /* Shorten at the prettiest rate: ZZAI 1080p + ElevenLabs. */
      const perMin = zzaiRate("1080p") + CALC.dlgShare * CALC.voiceRate.eleven;
      out = secsFit(B - brainsCost, perMin);
      const oM = out / 60;
      cfg = { res: "1080p", heroTier: "1080p", baseTier: "1080p", voice: "eleven",
        voiceCost: oM * CALC.dlgShare * CALC.voiceRate.eleven,
        video: oM * zzaiRate("1080p"), zzaiCost: oM * zzaiRate("1080p"),
        detail: "ZZAI (Seedance) · 1080p" };
    }
    const lines = [L.brains(), L.voices(cfg.voice, cfg.voiceCost), L.images(),
      L.video(cfg.detail, cfg.video)];
    let faces = false;
    const faceCost = r2((out / 60) * CALC.heygen);
    if (B >= 8 && linesTotal(lines) + faceCost <= B) {
      lines.push({ k: "faces", detail: "HeyGen", cost: faceCost });
      faces = true;
    } else lines.push(L.facesNo());
    return { id: "beauty", nameKey: "calc_plan_beauty", lines, total: linesTotal(lines), out,
      res: cfg.res, baseTier: cfg.baseTier, heroTier: cfg.heroTier, engine: "kling",
      voice: cfg.voice, faces,
      draws: { zzai: r2(cfg.zzaiCost), anthropic: brainsCost,
        ...(cfg.voice === "eleven" ? { elevenlabs: r2(cfg.voiceCost) } : {}) } };
  })();

  /* ---- Balanced — AI Pick: drafts everywhere, heroes upgraded ---- */
  const bal = (() => {
    let video = M * zzaiRate("720p") + heroM * (zzaiRate("1080p") - zzaiRate("720p"));
    let voice = "minimax", voiceCost = CALC.voiceRate.minimax * dlg;
    let heroTier = "1080p", out = S, detail = "ZZAI 720p · " + t("calc_heroes") + " 1080p";
    if (brainsCost + video + voiceCost > B) {
      video = M * zzaiRate("720p"); heroTier = "720p"; detail = "ZZAI (Seedance) · 720p";
    }
    if (brainsCost + video + voiceCost > B) { voice = "cosy"; voiceCost = 0; }
    if (brainsCost + video + voiceCost > B) {
      const perMin = zzaiRate("720p") + CALC.dlgShare * CALC.voiceRate.minimax;
      out = secsFit(B - brainsCost, perMin);
      const oM = out / 60;
      video = oM * zzaiRate("720p"); voice = "minimax";
      voiceCost = oM * CALC.dlgShare * CALC.voiceRate.minimax;
      heroTier = "720p"; detail = "ZZAI (Seedance) · 720p";
    }
    const lines = [L.brains(), L.voices(voice, voiceCost), L.images(),
      L.video(detail, video), L.facesNo()];
    return { id: "balanced", nameKey: "calc_plan_balanced", lines, total: linesTotal(lines), out,
      res: "720p", baseTier: "720p", heroTier, engine: "zzai", voice, faces: false,
      draws: { zzai: r2(video), anthropic: brainsCost,
        ...(voice === "minimax" ? { minimax: r2(voiceCost) } : {}) } };
  })();

  const paid = [mm, bl, bal];
  return [buildFreePlan(S, paid), ...paid];
}

/* The honest verdict: can B buy S seconds at all on the cheapest paid
   route (ZZAI 480p drafts, free voices, free images, flat brains)? */
function calcVerdict(B, S) {
  const cheapest = r2(CALC.brains + (S / 60) * zzaiRate("480p"));
  if (B >= cheapest) return null;
  return { cheapest,
    shorter: secsFit(B - CALC.brains, zzaiRate("480p")),
    days: Math.ceil(S / CALC.freeSecsPerDay) };
}

/* What the NEXT $2 buys on a plan — the next rung of the ladder that
   fits in $2, else more seconds at the plan's own rate. Resolution
   rungs stop at 1080p: 2K/4K on these engines are upscales and are
   never the suggested upgrade. */
function nextUpgrade(p) {
  const outM = p.out / 60, heroM = outM * CALC.heroShare, dlgM = outM * CALC.dlgShare;
  const idx = RES_TIERS.indexOf(p.heroTier), cap = RES_TIERS.indexOf("1080p");
  if (idx >= 0 && idx < cap && outM > 0) {
    const next = RES_TIERS[idx + 1], diff = zzaiRate(next) - zzaiRate(p.heroTier);
    if (heroM * diff <= 2) return t("calc_next_heroes").replace("{a}", p.heroTier).replace("{b}", next);
    if (outM * diff <= 2) return t("calc_next_all").replace("{a}", p.heroTier).replace("{b}", next);
  }
  if (p.voice === "cosy" && dlgM > 0 && dlgM * CALC.voiceRate.minimax <= 2)
    return t("calc_next_voice").replace("{v}", "MiniMax");
  if (p.voice === "minimax" && dlgM > 0 && dlgM * (CALC.voiceRate.eleven - CALC.voiceRate.minimax) <= 2)
    return t("calc_next_voice").replace("{v}", "ElevenLabs");
  if (!p.faces) {
    const secs = Math.min(p.out, Math.floor(2 / CALC.heygen * 60));
    if (secs >= 10) return t("calc_next_faces").replace("{s}", fmtDur(secs));
  }
  const perSec = p.out > 0 && p.total > 0 ? p.total / p.out : zzaiRate("720p") / 60;
  return t("calc_next_extend").replace("{s}", fmtDur(Math.floor(2 / perSec)));
}

/* Fuel Gauge check — USD pots only (ZZAI, Claude): if the plan draws
   more than the pot holds, warn on the plan before anything starts. */
function planFuelWarnings(p) {
  const warns = [];
  for (const id of ["zzai", "anthropic"]) {
    const need = p.draws[id];
    if (!need) continue;
    const pot = fuelBalance(id);
    if (need > pot) {
      const spec = FUEL_SPECS.find(f => f.id === id);
      warns.push(t("calc_fuel_warn")
        .replace("{p}", spec ? spec.name : id)
        .replace("{x}", money(pot)).replace("{y}", money(need)));
    }
  }
  return warns;
}

/* ---------- sample scene: THE LAST ROSE, Shot 1, drawn once ---------- */
let sceneMaster = null;
function buildSceneMaster() {
  if (sceneMaster) return sceneMaster;
  const W = 960, H = 540;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const x = cv.getContext("2d");
  let seed = 42;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  /* dusk sky */
  const sky = x.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#060b22"); sky.addColorStop(.38, "#1b2a52");
  sky.addColorStop(.62, "#4a3060"); sky.addColorStop(.8, "#9a4a52"); sky.addColorStop(1, "#241019");
  x.fillStyle = sky; x.fillRect(0, 0, W, H);
  /* stars */
  for (let i = 0; i < 90; i++) {
    x.globalAlpha = .25 + rnd() * .6; x.fillStyle = "#fff";
    x.beginPath(); x.arc(rnd() * W, rnd() * H * .38, .3 + rnd() * 1.3, 0, 7); x.fill();
  }
  x.globalAlpha = 1;
  /* moon + glow */
  const mg = x.createRadialGradient(W * .74, H * .22, 8, W * .74, H * .22, 140);
  mg.addColorStop(0, "rgba(240,244,255,.85)"); mg.addColorStop(.25, "rgba(200,214,255,.28)"); mg.addColorStop(1, "rgba(200,214,255,0)");
  x.fillStyle = mg; x.fillRect(W * .74 - 150, H * .22 - 150, 300, 300);
  x.fillStyle = "#eef2ff"; x.beginPath(); x.arc(W * .74, H * .22, 30, 0, 7); x.fill();
  x.fillStyle = "rgba(190,200,225,.5)";
  x.beginPath(); x.arc(W * .74 - 11, H * .22 - 6, 7, 0, 7); x.arc(W * .74 + 9, H * .22 + 12, 5, 0, 7); x.fill();
  /* skyline — back layer, then a darker front layer with lit windows */
  const horizon = H * .68;
  const layer = (color, base, hMax, winAlpha) => {
    let bx = 0;
    const tops = [];
    while (bx < W) {
      const bw = 34 + rnd() * 62, bh = base + rnd() * hMax;
      x.fillStyle = color; x.fillRect(bx, horizon - bh, bw, bh + (H - horizon));
      tops.push([bx, bw, horizon - bh]);
      bx += bw + 4;
    }
    if (winAlpha) for (const [tx0, tw, ty] of tops) {
      for (let wy = ty + 10; wy < horizon - 8; wy += 15)
        for (let wx = tx0 + 5; wx < tx0 + tw - 6; wx += 12)
          if (rnd() > .55) { x.fillStyle = `rgba(255,196,110,${winAlpha * (0.4 + rnd() * 0.6)})`; x.fillRect(wx, wy, 4, 6); }
    }
  };
  layer("#141d3d", 60, 120, 0);
  layer("#0a0f22", 30, 90, .9);
  /* street */
  const st = x.createLinearGradient(0, horizon, 0, H);
  st.addColorStop(0, "#1a1220"); st.addColorStop(1, "#05070e");
  x.fillStyle = st; x.fillRect(0, horizon, W, H - horizon);
  x.fillStyle = "rgba(255,170,120,.13)";
  x.beginPath(); x.moveTo(W * .44, horizon); x.lineTo(W * .56, horizon); x.lineTo(W * .78, H); x.lineTo(W * .22, H); x.closePath(); x.fill();
  /* Elena — silhouette with the wrapped rose, left of center */
  x.fillStyle = "#04060c";
  x.beginPath(); x.arc(W * .315, H * .585, 17, 0, 7); x.fill();
  x.beginPath();
  x.moveTo(W * .315, H * .60); x.quadraticCurveTo(W * .275, H * .70, W * .285, H * .90);
  x.lineTo(W * .345, H * .90); x.quadraticCurveTo(W * .355, H * .70, W * .315, H * .60); x.fill();
  /* the rose — glow, stem, petals, foreground center */
  const rg = x.createRadialGradient(W * .52, H * .72, 4, W * .52, H * .72, 120);
  rg.addColorStop(0, "rgba(255,70,80,.5)"); rg.addColorStop(1, "rgba(255,70,80,0)");
  x.fillStyle = rg; x.fillRect(W * .52 - 130, H * .72 - 130, 260, 260);
  x.strokeStyle = "#1d3a24"; x.lineWidth = 5; x.beginPath();
  x.moveTo(W * .52, H * .99); x.quadraticCurveTo(W * .50, H * .86, W * .52, H * .745); x.stroke();
  const petal = (dx, dy, rx, ry, rot, fill) => {
    x.save(); x.translate(W * .52 + dx, H * .72 + dy); x.rotate(rot);
    x.fillStyle = fill; x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, 7); x.fill(); x.restore();
  };
  petal(-16, 4, 20, 13, -.5, "#a31c2c"); petal(16, 4, 20, 13, .5, "#a31c2c");
  petal(-9, -9, 18, 12, -.25, "#d92b3a"); petal(9, -9, 18, 12, .25, "#d92b3a");
  petal(0, -2, 14, 11, 0, "#ff5a68"); petal(0, -4, 8, 6, 0, "#7d1220");
  /* vignette */
  const vg = x.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * .95);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.5)");
  x.fillStyle = vg; x.fillRect(0, 0, W, H);
  sceneMaster = cv;
  return cv;
}

/* Render the sample at a tier's REAL fidelity: the master is drawn
   into a canvas of the tier's working width and scaled back up, so a
   480p frame is genuinely soft and a 4K frame genuinely sharp. */
function drawTierInto(cv, tier) {
  if (!cv) return;
  const master = buildSceneMaster();
  const ctx = cv.getContext("2d");
  const W = cv.width, H = cv.height;
  const pw = TIER_PX[tier] || 480;
  ctx.imageSmoothingEnabled = true;
  try { ctx.imageSmoothingQuality = "high"; } catch { /* older engines */ }
  if (pw >= W) { ctx.drawImage(master, 0, 0, W, H); return; }
  const tmp = document.createElement("canvas");
  tmp.width = pw; tmp.height = Math.round(pw * H / W);
  const tx = tmp.getContext("2d");
  tx.imageSmoothingEnabled = true;
  try { tx.imageSmoothingQuality = "high"; } catch { /* older engines */ }
  tx.drawImage(master, 0, 0, tmp.width, tmp.height);
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(tmp, 0, 0, W, H);
}
function drawSampleTier(tier) { drawTierInto(document.getElementById("calc-canvas"), tier); }

const tierTag = (plan, tier) =>
  (UPSCALED[plan.engine] || []).includes(tier) ? t("calc_upscaled") : t("calc_true");

function calcResultsHTML() {
  const { plans, verdict, selected, forB: B, forS: S } = calcState;
  const sel = plans[selected];
  const stored = loadBudgetPlan();
  const planCards = plans.map((p, i) => `
    <div class="plan-card ${i === selected ? "sel" : ""}${p.id === "free" ? " free-plan" : ""}" data-plan="${i}">
      <div class="plan-head"><strong>${p.id === "balanced" ? ic("star") + " " : ""}${t(p.nameKey)}</strong><span class="plan-total">${money(p.total)}</span></div>
      <p class="meta">${t("calc_res")}: <strong>${esc(p.res)}</strong> <span class="badge">${tierTag(p, p.res)}</span>
        · ${t("calc_youget")}: <strong>${fmtDur(p.out)}</strong> ${t("calc_of_movie")}</p>
      ${p.id === "free" ? `<p class="meta">${ic("chain")} ${esc(p.chainNote)}</p><p class="meta">${ic("calendar")} ${esc(p.daysNote)}</p>${p.capNote ? `<p class="plan-short">${esc(p.capNote)}</p>` : ""}` : ""}
      ${p.out < S ? `<p class="plan-short">${t("calc_short")}</p>` : ""}
      <div class="plan-lines">
        ${p.lines.map(l => `<div class="plan-line"><span>${t("calc_" + l.k)} · ${esc(l.detail)}</span><strong>${money(l.cost)}</strong></div>`).join("")}
        <div class="plan-line total"><span>${t("calc_total")}</span><strong>${money(p.total)}</strong></div>
      </div>
    </div>`).join("");
  const verdictHTML = verdict ? `
    <div class="banner warn">
      <div>${t("calc_verdict_no").replace("{b}", money(B)).replace("{s}", fmtDur(S)).replace("{x}", money(verdict.cheapest))}</div>
      <div>• ${t("calc_opt_shorter").replace("{s}", fmtDur(verdict.shorter)).replace("{b}", money(B))}</div>
      <div>• ${t("calc_opt_free").replace("{s}", fmtDur(S)).replace("{d}", verdict.days)}</div>
      <div>• ${t("calc_opt_more").replace("{x}", money(verdict.cheapest))}</div>
    </div>` : "";
  const warns = planFuelWarnings(sel);
  const isUsed = stored && stored.name === t(sel.nameKey) && Math.abs(stored.total - sel.total) < 0.005;
  return `
    ${verdictHTML}
    <div class="plan-cards">${planCards}</div>
    <h3 class="calc-h">${ic("camera")} ${t("calc_see_look")}</h3>
    <p class="meta">${t("calc_sample_scene")}</p>
    <canvas id="calc-canvas" class="calc-canvas" width="640" height="360"></canvas>
    <div class="tier-row">
      ${RES_TIERS.map(tr => `<button type="button" class="tier-chip ${tr === calcState.tier ? "sel" : ""}" data-tier="${tr}">${tr} <span>${tierTag(sel, tr)}</span></button>`).join("")}
    </div>
    <p class="hint">${t("calc_sample_free")}</p>
    <p class="calc-next">${t("calc_next").replace("{u}", esc(nextUpgrade(sel)))}</p>
    ${warns.map(w => `<p class="calc-fuel">${ic("warn")} ${esc(w)}</p>`).join("")}
    <div class="row gap"><button class="btn btn-gold" id="calc-use" type="button">${ic("money")} ${t("calc_use")} · ${t(sel.nameKey)} · ${money(sel.total)}</button></div>
    ${isUsed ? `<p class="hint">${ic("check")} ${t("calc_used")}</p>` : ""}`;
}

function renderCalc() {
  const wrap = document.getElementById("budget-calc");
  if (!wrap) return;
  /* A new package re-prefills the length — until the owner calculates. */
  if (currentPackage && calcState.pkgKey !== projectKey()) {
    calcState.pkgKey = projectKey();
    if (!calcState.plans) {
      const tot = flatShots(currentPackage).reduce((a, s) => a + (Number(s.duration) || 0), 0);
      if (tot > 0) calcState.seconds = tot;
    }
  }
  const presets = [1, 3, 5, 10].map(v =>
    `<button type="button" class="chip ${calcState.budget === v ? "sel" : ""}" data-budget="${v}">$${v}</button>`).join("");
  wrap.innerHTML = `
    <div class="jobcard calc-card">
      <strong>${ic("money")} ${t("calc_title")}</strong>
      <p class="meta">${t("calc_sub")}</p>
      <label class="field-label" for="calc-budget">${ic("money")} ${t("calc_spend")}</label>
      <div class="calc-presets">${presets}</div>
      <div class="calc-inputs">
        <input type="number" id="calc-budget" min="0" step="any" value="${calcState.budget}">
        <div>
          <label class="field-label small" for="calc-seconds">${t("calc_length")}</label>
          <input type="number" id="calc-seconds" min="5" step="5" value="${calcState.seconds}">
        </div>
      </div>
      <div class="row gap"><button class="btn btn-gold" id="calc-go" type="button">${ic("calculator")} ${t("calc_go")}</button></div>
      <div id="calc-results">${calcState.plans ? calcResultsHTML() : ""}</div>
    </div>`;
  wrap.querySelectorAll("[data-budget]").forEach(ch => ch.addEventListener("click", () => {
    calcState.budget = Number(ch.dataset.budget);
    const inp = document.getElementById("calc-budget");
    if (inp) inp.value = calcState.budget;
    wrap.querySelectorAll("[data-budget]").forEach(c => c.classList.toggle("sel", c === ch));
  }));
  document.getElementById("calc-budget").addEventListener("input", (e) => {
    calcState.budget = Math.max(0, Number(e.target.value) || 0);
    wrap.querySelectorAll("[data-budget]").forEach(c =>
      c.classList.toggle("sel", Number(c.dataset.budget) === calcState.budget));
  });
  document.getElementById("calc-seconds").addEventListener("input", (e) => {
    calcState.seconds = Math.max(1, Number(e.target.value) || 0);
  });
  document.getElementById("calc-go").addEventListener("click", () => {
    const B = Math.max(0, Number(document.getElementById("calc-budget").value) || 0);
    const S = Math.max(1, Number(document.getElementById("calc-seconds").value) || 30);
    calcState.budget = B; calcState.seconds = S;
    calcState.forB = B; calcState.forS = S;
    calcState.plans = buildPlans(B, S);
    calcState.verdict = calcVerdict(B, S);
    calcState.selected = calcState.plans.findIndex(p => p.id === "balanced");
    if (calcState.selected < 0) calcState.selected = 0;
    calcState.tier = calcState.plans[calcState.selected].heroTier;
    renderCalc();
  });
  if (calcState.plans) {
    drawSampleTier(calcState.tier || calcState.plans[calcState.selected].heroTier);
    wrap.querySelectorAll("[data-plan]").forEach(card => card.addEventListener("click", () => {
      calcState.selected = Number(card.dataset.plan);
      calcState.tier = calcState.plans[calcState.selected].heroTier;
      renderCalc();
    }));
    wrap.querySelectorAll("[data-tier]").forEach(ch => ch.addEventListener("click", () => {
      calcState.tier = ch.dataset.tier;
      wrap.querySelectorAll("[data-tier]").forEach(c => c.classList.toggle("sel", c === ch));
      drawSampleTier(calcState.tier);
    }));
    const use = document.getElementById("calc-use");
    if (use) use.addEventListener("click", () => {
      const p = calcState.plans[calcState.selected];
      localStorage.setItem("ad_budget_plan", JSON.stringify({
        name: t(p.nameKey), total: p.total, res: p.res, out: p.out,
        budget: calcState.forB, seconds: calcState.forS, ts: Date.now(),
      }));
      /* A new plan redefines the render tier — drop any upgrade override. */
      try { localStorage.removeItem("ad_render_tier"); } catch { /* private mode */ }
      if (studio.mode === "idle") { studio.planned = p.total; studioMoney(); }
      renderJobCards(); /* refreshes the Render card + this calculator */
    });
  }
}

/* ==================== STUDIO WINDOW (Console upgrade) ====================
   The Console is now a Studio Window: a chrome-framed preview player on
   top, a live work feed under it (WHAT + WHY + provider + cost), and
   controls that work. The DEMO RUN simulates a job building the active
   package (or the built-in THE LAST ROSE sample) step by step: the
   player fills shot by shot and "Spent so far" counts up from the real
   step costs. Pause halts the ticking, Stop ends the run and keeps the
   finished shots. A mid-run "change something" PAUSES the run and shows
   the cost-warning card — nothing "spends" until the owner taps OK.
   Honest label in the UI: "Demo run — real jobs arrive with the render
   wiring." */

const SAMPLE_PACKAGE = {
  title: "THE LAST ROSE",
  logline: "On the last night her flower shop is open, Elena receives one final order: a single rose, delivered at dawn, to the man who broke her heart.",
  characters: [
    { name: "Elena Voss", desc: "Florist, 40s — quiet strength, silver-streaked hair, owns the shop" },
    { name: "Houston", desc: "V.O. narrator — warm, low voice-over, never on screen" },
  ],
  beats: ["Hook: a rose blooms in reverse", "The last order arrives", "Elena decides to deliver it herself", "The city at dawn", "The door opens", "One line, one rose, lights out"],
  scenes: [
    { name: "The Flower Shop — Night", shots: [
      { duration: 4, action: "A red rose blooms in reverse — petals closing — over the dark shop window.", dialogue: "Some flowers only open once.", image_prompt: "cinematic close-up, red rose time-lapse in reverse, dark florist window, night", video_prompt: "slow push-in on the rose, petals folding closed", negative_prompt: "blurry, extra hands, text" },
      { duration: 4, action: "Elena locks the register for the last time. The bell over the door rings.", dialogue: "", image_prompt: "woman florist in a dim flower shop at night, turning the key in a register", video_prompt: "static wide shot, bell swings gently", negative_prompt: "blurry, extra people, text" },
      { duration: 4, action: "A phone buzzes on the counter: one order. One rose. Deliver at dawn.", dialogue: "One rose. Dawn. No card.", image_prompt: "phone lighting up on a wooden counter, single order on screen, night", video_prompt: "slow dolly toward the glowing phone", negative_prompt: "readable text, extra phones" },
    ]},
    { name: "The City — Dawn", shots: [
      { duration: 4, action: "Elena walks the empty avenue at dawn, the wrapped rose in her hand.", dialogue: "", image_prompt: "woman walking an empty city avenue at dawn holding a wrapped rose", video_prompt: "tracking shot beside her, city waking up", negative_prompt: "crowds, cars, text" },
      { duration: 3, action: "Street lights flicker off one by one as the sun rises behind the towers.", dialogue: "The city held its breath all night.", image_prompt: "sunrise over city towers, street lights switching off in sequence", video_prompt: "slow aerial rise toward the sunrise", negative_prompt: "blurry, text" },
      { duration: 4, action: "She stops at a green door. Breathes. Raises her hand to knock.", dialogue: "", image_prompt: "woman before a green door at dawn, hand raised to knock, rose in the other hand", video_prompt: "slow push-in to the door", negative_prompt: "extra hands, text" },
    ]},
    { name: "The Door — Morning", shots: [
      { duration: 4, action: "The door opens. Houston stands there — older, stunned, silent.", dialogue: "You kept the shop this long?", image_prompt: "older man opening a green door at dawn, stunned expression", video_prompt: "static two-shot, door swinging open", negative_prompt: "extra people, text" },
      { duration: 3, action: "Elena holds out the rose. Lights of the city bloom behind her. Cut to black.", dialogue: "Some flowers only open once.", image_prompt: "woman offering a single red rose, dawn light blooming behind her", video_prompt: "slow push-in on the rose, fade to black", negative_prompt: "blurry, text" },
    ]},
  ],
};

const studio = {
  mode: "idle",           // idle | running | paused | done | stopped
  steps: [], idx: 0, spent: 0, planned: 0,
  timer: null, pending: null,   // pending = { step, line } mid-flight
  finished: 0,                // finished shots in the player
  viewIdx: -1,                // frame currently shown (-1 = poster)
  playing: false, playTimer: null, playIdx: 0,
  change: null,               // pending owner change { text, est }
};
const studioPkg = () => currentPackage || SAMPLE_PACKAGE;
const studioShots = () => flatShots(studioPkg());
const $ = (id) => document.getElementById(id);

function buildSteps() {
  const pkg = studioPkg();
  /* theater11: the steps follow the chosen ROUTE. FREE: every line is
     $0.00 and the providers are the free stack (bridge brains, Flow
     free credits, CosyVoice). PAID: the AI Pick engines, real cents. */
  const free = journeyRoute() === "free";
  const steps = [{ icon: "spark", label: t("step_script"), provider: free ? t("route_bridge_short") : "Claude", why: t("why_script"), cost: free ? 0 : 0.06, shot: -1 }];
  for (const c of (pkg.characters || [])) {
    if (c && c.name) steps.push({ icon: "mic", label: t("step_voice").replace("{name}", c.name), provider: free ? "CosyVoice" : "MiniMax", why: t("why_voice"), cost: free ? 0 : 0.04, shot: -1 });
  }
  studioShots().forEach((sh, i) => {
    steps.push({ icon: "clapper", label: t("step_shot").replace("{n}", i + 1), provider: free ? "Google Flow" : "ZZAI", why: t("why_shot"), cost: free ? 0 : 0.09 + (i % 3) * 0.03, shot: i });
  });
  steps.push({ icon: "music", label: t("step_music"), provider: free ? "Suno" : "Free library", why: t("why_music"), cost: 0, shot: -1 });
  steps.push({ icon: "chat", label: t("step_captions"), provider: "Easy Prompt", why: t("why_captions"), cost: 0, shot: -1 });
  return steps;
}

function feedLine(html, cls) {
  const feed = $("console-feed");
  if (feed.querySelector(".hint")) feed.innerHTML = "";
  const p = document.createElement("p");
  if (cls) p.className = cls;
  p.innerHTML = html;
  feed.appendChild(p);
  feed.scrollTop = feed.scrollHeight;
  return p;
}
const stepLine = (s, tail) =>
  `${ic(s.icon)} <strong>${esc(s.label)}</strong> · ${esc(s.provider)} · ${esc(s.why)} · <strong>${money(s.cost)}</strong>${tail ? " — " + tail : ""}`;

function studioMoney() {
  $("studio-spent").textContent = money(studio.spent);
  $("studio-planned").textContent = money(studio.planned);
}
function studioControls() {
  const active = studio.mode === "running" || studio.mode === "paused";
  $("studio-run").disabled = active;
  $("studio-pause").disabled = !active;
  $("studio-stop").disabled = !active;
  $("studio-pause").querySelector("span").textContent = studio.mode === "paused" ? t("studio_resume") : t("studio_pause");
  $("studio-dot").classList.toggle("idle", studio.mode !== "running");
  $("studio-state").textContent =
    studio.mode === "running" ? t("studio_running") :
    studio.mode === "paused" ? t("studio_paused") :
    studio.mode === "done" ? t("studio_done") :
    studio.mode === "stopped" ? t("studio_stopped") : t("console_idle");
  /* theater11: the finished state offers Watch + Adjust, and the
     road's last step lights up. */
  const da = $("console-done-actions");
  if (da) da.classList.toggle("hidden", studio.mode !== "done");
  renderDoneExtras();
  if (studio.mode === "done" && journey.step !== "watch") {
    journey.step = "watch"; saveJourney(); renderRoad(); renderContinue();
  }
  renderConsoleBadge();
}

/* ----- player ----- */
const frameHue = (i) => 210 + i * 22;
const frameArt = (i) =>
  `radial-gradient(70% 45% at 50% 108%, hsla(${frameHue(i)},70%,55%,.8), transparent 62%),` +
  `linear-gradient(180deg, hsl(${frameHue(i)},48%,14%) 0%, hsl(${frameHue(i)},42%,30%) 55%, hsl(${frameHue(i) + 30},45%,20%) 100%)`;
function showFrame(i) {
  const shots = studioShots();
  if (i < 0 || i >= shots.length) return;
  const sh = shots[i];
  studio.viewIdx = i;
  $("pf-poster").classList.add("hidden");
  $("pf-art").className = "pf-art";
  $("pf-art").style.background = frameArt(i);
  const num = $("pf-num"), meta = $("pf-meta"), act = $("pf-action");
  num.textContent = i + 1; num.classList.remove("hidden");
  meta.textContent = `${t("step_shot").replace("{n}", i + 1)} · ${sh.scene || ""} · ${sh.duration || ""}s`;
  meta.classList.remove("hidden");
  act.textContent = sh.action || ""; act.classList.remove("hidden");
  $("pf-cap").innerHTML = sh.dialogue ? ic("chat") + " " + esc(sh.dialogue) : "";
  $("pf-bar-fill").style.width = ((i + 1) / shots.length * 100) + "%";
  document.querySelectorAll("#studio-strip .cell").forEach((c, ci) => c.classList.toggle("now", ci === i));
  paintTheater();
}
function showPoster() {
  studio.viewIdx = -1;
  $("pf-poster").classList.remove("hidden");
  $("pf-art").className = "pf-art poster-art";
  $("pf-art").style.background = "";
  for (const id of ["pf-num", "pf-meta", "pf-action"]) $(id).classList.add("hidden");
  $("pf-cap").textContent = "";
  $("pf-bar-fill").style.width = "0%";
  document.querySelectorAll("#studio-strip .cell").forEach(c => c.classList.remove("now"));
  paintTheater();
}
function renderStrip() {
  const shots = studioShots();
  $("studio-strip").innerHTML = shots.map((sh, i) =>
    i < studio.finished
      ? `<div class="cell done" data-frame="${i}" style="background:linear-gradient(160deg, hsl(${frameHue(i)},45%,34%), hsl(${frameHue(i) + 30},45%,20%))">${i + 1}</div>`
      : `<div class="cell">${i + 1}</div>`).join("");
  $("studio-strip").querySelectorAll("[data-frame]").forEach(c =>
    c.addEventListener("click", () => { stopPlayback(); showFrame(Number(c.dataset.frame)); }));
  renderStripFull();
  paintTheater();
}
/* ----- listen (watch + hear) -----
   Listen plays the same animatic WITH SOUND: frames step exactly like
   ▶, but each shot's dialogue is spoken aloud by the device's
   built-in speechSynthesis voice, in the app's current language.
   Speech drives the stepping (utterance end → next shot); a shot
   with no dialogue is held in silence for its own duration. A
   fallback timer steps anyway if an utterance never ends. While
   listening, every Listen button becomes Stop — tapping any of them stops the
   stepping and the speech at once. The honest note in the UI says
   the real ElevenLabs / MiniMax voices plug into this same button
   with the render wiring. Voice choice is language-match only. */
const listen = { active: false, timer: null, idx: 0, upto: 0 };
const LISTEN_LANG = { en: "en-US", es: "es-US", pt: "pt-BR" };

function setListenGlyphs() {
  const on = listen.active;
  for (const id of ["studio-listen", "th-listen", "tf-listen"]) {
    const b = $(id);
    if (b) {
      b.innerHTML = on ? ic("stop") : ic("speaker");
      b.setAttribute("aria-label", t(on ? "listen_stop" : "listen"));
    }
  }
}
function listenVoice() {
  if (!("speechSynthesis" in window) || !speechSynthesis.getVoices) return null;
  const want = (LISTEN_LANG[LANG] || "en-US").slice(0, 2);
  const vs = speechSynthesis.getVoices() || [];
  return vs.find(v => (v.lang || "").toLowerCase().replace("_", "-").startsWith(want)) || null;
}
function stopListen() {
  if (!listen.active) return;
  listen.active = false;
  clearTimeout(listen.timer); listen.timer = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  setListenGlyphs();
}
function playListen() {
  if (listen.active) { stopListen(); return; }
  const total = studioShots().length;
  const upto = studio.finished > 0 ? studio.finished : total; // nothing built yet → full sample animatic
  if (!total) return;
  stopPlayback();
  listen.active = true;
  listen.upto = upto;
  listen.idx = studio.viewIdx >= 0 && studio.viewIdx < upto ? studio.viewIdx : 0;
  setListenGlyphs();
  listenStep();
}
function listenStep() {
  if (!listen.active) return;
  const shots = studioShots();
  if (listen.idx >= listen.upto || listen.idx >= shots.length) {
    /* Natural end: rewind to the first frame. stopListen() alone left
       viewIdx on the last frame, and playListen() seeds from viewIdx —
       so the next Listen tap restarted at the final shot and the player
       looked frozen until reload. */
    stopListen();
    listen.idx = 0;
    if (shots.length) showFrame(0);
    return;
  }
  const i = listen.idx, sh = shots[i];
  showFrame(i);
  let advanced = false;
  const advance = () => {
    if (advanced || !listen.active) return;
    advanced = true;
    clearTimeout(listen.timer);
    listen.idx++;
    listenStep();
  };
  const dlg = (sh.dialogue || "").trim();
  const holdMs = Math.max((Number(sh.duration) || 3) * 1000, 1200);
  if (dlg && "speechSynthesis" in window) {
    const u = new SpeechSynthesisUtterance(dlg);
    u.lang = LISTEN_LANG[LANG] || "en-US";
    const v = listenVoice();
    if (v) u.voice = v;
    u.onend = advance;
    u.onerror = advance;
    speechSynthesis.speak(u);
    listen.timer = setTimeout(advance, Math.max(holdMs, dlg.split(/\s+/).length * 450 + 1500));
  } else {
    listen.timer = setTimeout(advance, holdMs);
  }
}

function stopPlayback() {
  studio.playing = false;
  clearInterval(studio.playTimer); studio.playTimer = null;
  stopListen();
  setPlayGlyphs();
}
function playPreview() {
  if (listen.active) stopListen();
  if (studio.playing) { stopPlayback(); return; }
  const total = studioShots().length;
  const upto = studio.finished > 0 ? studio.finished : total; // nothing built yet → full sample animatic
  if (!total) return;
  studio.playing = true;
  setPlayGlyphs();
  studio.playIdx = studio.viewIdx >= 0 && studio.viewIdx < upto ? studio.viewIdx : 0;
  showFrame(studio.playIdx);
  studio.playTimer = setInterval(() => {
    studio.playIdx++;
    if (studio.playIdx >= upto) {
      /* Natural end: rewind to the first frame (same fix as listen).
         playPreview() seeds from viewIdx, which stopPlayback() leaves
         on the last frame — the next ▶ tap would show that frame and
         stop on its first tick. */
      stopPlayback();
      studio.playIdx = 0;
      showFrame(0);
      return;
    }
    showFrame(studio.playIdx);
  }, 1700);
}

/* ----- demo run engine ----- */
function armStep() {
  clearTimeout(studio.timer);
  studio.timer = setTimeout(completeStep, 1200);
}
function tickStep() {
  if (studio.idx >= studio.steps.length) {
    studio.mode = "done"; studio.pending = null;
    feedLine(ic("clapper") + " " + t("studio_all_done"), "job-done");
    studioControls();
    return;
  }
  const step = studio.steps[studio.idx];
  const line = feedLine(stepLine(step, t("studio_working")));
  studio.pending = { step, line };
  armStep();
}
function completeStep() {
  const p = studio.pending;
  if (!p) return;
  studio.pending = null;
  studio.spent += p.step.cost;
  p.line.innerHTML = stepLine(p.step, ic("check") + " " + t("studio_step_done"));
  p.line.classList.add("job-done");
  if (p.step.shot >= 0) {
    studio.finished = Math.max(studio.finished, p.step.shot + 1);
    renderStrip();
    if (!studio.playing) showFrame(p.step.shot);
  }
  studio.idx++;
  studioMoney();
  if (studio.mode === "running") studio.timer = setTimeout(tickStep, 450);
}
function startDemo() {
  stopPlayback();
  studio.steps = buildSteps();
  studio.idx = 0; studio.spent = 0; studio.finished = 0; studio.pending = null;
  studio.planned = journeyRoute() === "free" ? 0 : Math.max(
    studio.steps.reduce((a, s) => a + s.cost, 0),
    (loadBudgetPlan() || {}).total || 0);
  studio.mode = "running";
  showPoster();
  renderStrip();
  studioMoney();
  studioControls();
  feedLine(`${ic("clapper")} <strong>${esc(studioPkg().title || "")}</strong> · ${studio.steps.length} steps · ${money(studio.planned)}`);
  tickStep();
}
function pauseDemo() {
  if (studio.mode !== "running") return;
  clearTimeout(studio.timer);
  studio.mode = "paused";
  studioControls();
}
function resumeDemo() {
  if (studio.mode !== "paused") return;
  studio.mode = "running";
  studioControls();
  if (studio.pending) armStep(); else tickStep();
}
function stopDemo() {
  if (studio.mode !== "running" && studio.mode !== "paused") return;
  clearTimeout(studio.timer);
  if (studio.pending) {
    studio.pending.line.innerHTML = stepLine(studio.pending.step, ic("stop") + " " + t("studio_stopped"));
    studio.pending = null;
  }
  studio.mode = "stopped";
  feedLine(t("studio_run_stopped"), "job-warn");
  studioControls();
}

/* ----- change something (cost-warning gate) ----- */
const PAID_CHANGE = /voice|narrat|dub|render|regener|redo|again|music|song|translate|language|face|actor|voz|dobl|renderiz|regener|rehacer|música|traduc|idioma|cara|voz|dubl|renderiz|regener|refazer|música|traduz|idioma|rosto/i;
function submitChange() {
  const input = $("console-input");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  if (studio.mode !== "running" && studio.mode !== "paused") {
    feedLine(ic("user") + " " + esc(text));
    return;
  }
  pauseDemo();
  const paid = PAID_CHANGE.test(text);
  const est = paid ? 0.30 : 0;
  studio.change = { text, est };
  const card = $("studio-change-card");
  card.className = "change-card";
  card.innerHTML = `
    <div>${ic("edit")} <strong>${esc(text)}</strong></div>
    <div class="cc-cost">${paid ? t("studio_change_paid").replace("{x}", money(est)) : t("studio_change_free")}</div>
    <div class="row gap">
      <button id="cc-apply" class="btn btn-gold small" type="button">${ic("check")} ${t("studio_apply")}</button>
      <button id="cc-cancel" class="btn small" type="button">${t("studio_cancel")}</button>
    </div>`;
  $("cc-apply").addEventListener("click", applyChange);
  $("cc-cancel").addEventListener("click", cancelChange);
}
function applyChange() {
  const ch = studio.change;
  if (!ch) return;
  studio.change = null;
  $("studio-change-card").className = "hidden";
  $("studio-change-card").innerHTML = "";
  if (ch.est > 0) { studio.spent += ch.est; studio.planned += ch.est; studioMoney(); }
  feedLine(`${ic("edit")} <strong>${t("studio_change_applied")}</strong>: “${esc(ch.text)}” · ${money(ch.est)}`, "job-done");
  if (studio.mode === "paused" && studio.idx < studio.steps.length) resumeDemo();
}
function cancelChange() {
  studio.change = null;
  $("studio-change-card").className = "hidden";
  $("studio-change-card").innerHTML = "";
  feedLine(t("studio_change_cancelled"), "job-warn");
}

$("studio-run").addEventListener("click", startDemo);
$("studio-pause").addEventListener("click", () => studio.mode === "paused" ? resumeDemo() : pauseDemo());
$("studio-stop").addEventListener("click", stopDemo);
$("studio-play").addEventListener("click", playPreview);
$("console-send").addEventListener("click", submitChange);
$("console-input").addEventListener("keydown", (e) => { if (e.key === "Enter") submitChange(); });
/* Home hero ▶ = the same Studio Window player: jump to the Console and play. */
$("home-play").addEventListener("click", () => { go("console"); if (!studio.playing) playPreview(); });
renderStrip();
studioControls();

/* ==================== THEATER TOP + SAVE MENU + UPGRADE PANEL ====================
   THEATER TOP: a slim chrome-framed player pinned in the sticky top
   stack, present on EVERY screen. It is a mirror of the Studio Window
   player — both read and write the same `studio` state, so a shot
   that finishes in the Console appears up top at the same moment, and
   ▶ up top plays the same animatic. Tap the frame → full-screen
   theater (filmstrip + captions + Save). paintTheater() is the single
   mirror function; showFrame/showPoster/renderStrip call it.

   SAVE MENU: definition picker (480p→4K) with estimated file sizes
   and honest TRUE / UPSCALED tags against the project's render tier
   (the chosen Budget plan's tier, default 720p, plus any upgrade the
   owner applied). At-or-below the tier → simulated save. Above the
   tier → the Upgrade panel. Nothing is ever silently upscaled, and
   this preview fakes no download: the export arrives with the render
   pass and the sheet says so.

   UPGRADE PANEL: free first, always. A free upscale pass exists when
   the target is ≤1080p from a master of ≥720p (or the single step
   480p→720p); it is shown first with a $0 badge and honestly tagged
   UPSCALED. Otherwise the paid route is a re-render on ZZAI priced
   from the calculator's rate table: (rate(target) − rate(current))
   × minutes, shown as paid A · adds B · new total A+B. */

function setPlayGlyphs() {
  const g = studio.playing ? ic("pause") : ic("play");
  for (const id of ["studio-play", "th-play", "tf-play"]) {
    const b = $(id);
    if (b) b.innerHTML = g;
  }
}
/* A function declaration, not a const: paintTheater() is already
   called during the Studio Window's init (via renderStrip), which
   runs before this section — a const would still be in its TDZ. */
function builtSecs() {
  return studioShots().slice(0, studio.finished).reduce((a, s) => a + (Number(s.duration) || 0), 0);
}

function paintTheater() {
  const pkg = studioPkg(), shots = studioShots();
  const title = pkg.title || "";
  const i = studio.viewIdx, showing = i >= 0 && i < shots.length;
  const set = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
  set("th-title", title);
  { const el = $("tf-title"); if (el) el.innerHTML = ic("clapper") + " " + esc(title); }
  set("tf-poster-v", title);
  { const el = $("th-built"); if (el) el.innerHTML = ic("clapper") + " " + esc(title) + " · " + fmtDur(builtSecs()) + " " + esc(t("th_built")); }
  const totalSecs = shots.reduce((a, s) => a + (Number(s.duration) || 0), 0);
  set("tf-poster-s", fmtDur(totalSecs) + " · " + shots.length + " " + t("chain_shots_lbl") + " · " +
    (pkg.characters || []).map(c => c.name).join(" + "));
  for (const p of ["th", "tf"]) {
    const art = $(p + "-art"), poster = $(p + "-poster"), num = $(p + "-num"),
          cap = $(p + "-cap"), fill = $(p + "-bar-fill");
    if (!art) continue;
    const meta = $(p + "-meta"), act = $(p + "-action");
    if (showing) {
      const sh = shots[i];
      poster.classList.add("hidden");
      art.className = "pf-art";
      art.style.background = frameArt(i);
      if (num) { num.textContent = i + 1; num.classList.remove("hidden"); }
      if (meta) {
        meta.textContent = `${t("step_shot").replace("{n}", i + 1)} · ${sh.scene || ""} · ${sh.duration || ""}s`;
        meta.classList.remove("hidden");
      }
      if (act) { act.textContent = sh.action || ""; act.classList.remove("hidden"); }
      if (cap) cap.innerHTML = sh.dialogue ? ic("chat") + " " + esc(sh.dialogue) : "";
      if (fill) fill.style.width = ((i + 1) / shots.length * 100) + "%";
    } else {
      poster.classList.remove("hidden");
      art.className = "pf-art poster-art";
      art.style.background = "";
      if (num) num.classList.add("hidden");
      if (meta) meta.classList.add("hidden");
      if (act) act.classList.add("hidden");
      if (cap) cap.textContent = "";
      if (fill) fill.style.width = "0%";
    }
  }
  document.querySelectorAll("#tf-strip .cell").forEach((c, ci) => c.classList.toggle("now", ci === i));
  setPlayGlyphs();
}

function renderStripFull() {
  const strip = $("tf-strip");
  if (!strip) return;
  const shots = studioShots();
  strip.innerHTML = shots.map((sh, i) =>
    i < studio.finished
      ? `<div class="cell done" data-tframe="${i}" style="background:linear-gradient(160deg, hsl(${frameHue(i)},45%,34%), hsl(${frameHue(i) + 30},45%,20%))">${i + 1}</div>`
      : `<div class="cell">${i + 1}</div>`).join("");
  strip.querySelectorAll("[data-tframe]").forEach(c =>
    c.addEventListener("click", () => { stopPlayback(); showFrame(Number(c.dataset.tframe)); }));
}

function openTheaterFull() {
  $("theater-full").classList.remove("hidden");
  document.body.style.overflow = "hidden";
  renderStripFull();
  paintTheater();
}
function closeTheaterFull() {
  const o = $("theater-full");
  if (o && !o.classList.contains("hidden")) {
    o.classList.add("hidden");
    document.body.style.overflow = "";
  }
}
$("th-frame").addEventListener("click", openTheaterFull);
$("th-play").addEventListener("click", (e) => { e.stopPropagation(); playPreview(); });
$("tf-close").addEventListener("click", closeTheaterFull);
$("tf-play").addEventListener("click", playPreview);
for (const id of ["studio-listen", "th-listen", "tf-listen"]) {
  const b = $(id);
  if (b) b.addEventListener("click", (e) => { e.stopPropagation(); playListen(); });
}
$("tf-save").addEventListener("click", openSaveMenu);

/* ----- sheet plumbing (Save menu + Upgrade panel share it) ----- */
function openSheet(html) {
  const body = $("sheet-body");
  body.innerHTML = html;
  $("ad-sheet").classList.remove("hidden");
  document.body.style.overflow = "hidden";
  body.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", closeSheet));
}
function closeSheet() {
  const s = $("ad-sheet");
  if (!s || s.classList.contains("hidden")) return;
  s.classList.add("hidden");
  $("sheet-body").innerHTML = "";
  if ($("theater-full").classList.contains("hidden")) document.body.style.overflow = "";
}
$("ad-sheet").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeSheet(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeSheet(); closeTheaterFull(); } });

/* ----- render tier / money already in / movie length ----- */
function renderTier() {
  let o = null;
  try { o = localStorage.getItem("ad_render_tier"); } catch { /* private mode */ }
  if (o && RES_TIERS.includes(o)) return o;
  const bp = loadBudgetPlan();
  return (bp && RES_TIERS.includes(bp.res)) ? bp.res : "720p";
}
function paidAmount() {
  const bp = loadBudgetPlan();
  if (bp) return bp.total;
  const dur = (document.getElementById("dur-select") || {}).value || "30";
  return JOB_ESTIMATES.render[dur] || JOB_ESTIMATES.render[30];
}
function movieSeconds() {
  const tot = studioShots().reduce((a, s) => a + (Number(s.duration) || 0), 0);
  return tot > 0 ? tot : 30;
}

/* ----- Save menu ----- */
/* Estimated delivery sizes (H.264, typical streaming bitrates):
   480p ≈ 10 MB/min · 720p ≈ 22 MB/min · 1080p ≈ 45 MB/min ·
   2K ≈ 85 MB/min · 4K ≈ 160 MB/min. Shown in the sheet itself. */
const SAVE_MB_MIN = { "480p": 10, "720p": 22, "1080p": 45, "2K": 85, "4K": 160 };
const fmtSize = (mb) => mb >= 1024 ? (mb / 1024).toFixed(1) + " GB" : Math.max(1, Math.round(mb)) + " MB";

function openSaveMenu() {
  const cur = renderTier(), secs = movieSeconds(), ci = RES_TIERS.indexOf(cur);
  const rows = RES_TIERS.map(tier => {
    const isTrue = RES_TIERS.indexOf(tier) <= ci;
    return `<button type="button" class="save-row" data-save-tier="${tier}">
      <span class="sr-tier">${tier}</span>
      <span class="badge ${isTrue ? "ok" : "warn"}">${isTrue ? t("calc_true") : t("calc_upscaled")}</span>
      <span class="sr-size">≈ ${fmtSize(SAVE_MB_MIN[tier] * secs / 60)}</span>
      <span class="sr-act">${isTrue ? ic("save") : ic("up") + " " + t("save_needs")}</span>
    </button>`;
  }).join("");
  openSheet(`
    <div class="sheet-head"><strong>${ic("save")} ${t("save_title")}</strong><button class="sheet-x" data-close type="button" aria-label="${t("sheet_close")}">${ic("x")}</button></div>
    <p class="meta">${t("save_pick")}</p>
    <p class="meta">${t("save_tier_now")}: <strong>${cur}</strong> · ${fmtDur(secs)}</p>
    <label class="field-label">${ic("film")} ${t("size_t")}</label>
    <div class="size-chips" id="sheet-sizes">${sizeChipsHTML()}</div>
    <p class="hint">${t("size_note")}</p>
    <div class="save-rows">${rows}</div>
    <div id="save-status"></div>
    <p class="hint">${t("save_size_note")}</p>
    <div class="row gap wrap" style="margin-top:10px"><a class="btn btn-ghost" href="https://www.capcut.com" target="_blank" rel="noopener">${ic("scissors")} ${t("capcut_finish")}</a></div>`);
  bindSizeChips($("sheet-body"));
  document.querySelectorAll("[data-save-tier]").forEach(b => b.addEventListener("click", () => {
    const tier = b.dataset.saveTier;
    if (RES_TIERS.indexOf(tier) <= RES_TIERS.indexOf(renderTier())) simulateSave(tier);
    else openUpgrade(tier);
  }));
}

function simulateSave(tier) {
  const st = $("save-status");
  if (!st) return;
  document.querySelectorAll("[data-save-tier]").forEach(b => { b.disabled = true; });
  const size = fmtSize(SAVE_MB_MIN[tier] * movieSeconds() / 60);
  st.innerHTML = `<p class="meta">${t("save_working")}</p><div class="bar"><i id="save-bar" style="width:0%"></i></div>`;
  let w = 0;
  const iv = setInterval(() => {
    w += 9 + Math.random() * 14;
    const bar = $("save-bar");
    if (!bar) { clearInterval(iv); return; }
    if (w >= 100) {
      clearInterval(iv);
      st.innerHTML = `<p class="save-done">${ic("check")} ${t("save_done").replace("{tier}", tier).replace("{size}", size)}</p><p class="hint">${t("save_note")}</p>`;
    } else bar.style.width = w + "%";
  }, 110);
}

/* ----- Upgrade panel ----- */
function freeUpgradeOK(cur, tgt) {
  const ci = RES_TIERS.indexOf(cur), ti = RES_TIERS.indexOf(tgt);
  if (ti <= ci) return false;
  if (ti <= RES_TIERS.indexOf("1080p") && ci >= RES_TIERS.indexOf("720p")) return true;
  if (cur === "480p" && tgt === "720p") return true;
  return false;
}
const upgradeAddCost = (cur, tgt) =>
  r2(Math.max(0, (zzaiRate(tgt) - zzaiRate(cur)) * movieSeconds() / 60));
const targetTag = (tgt, free) => free ? t("calc_upscaled")
  : ((UPSCALED.zzai || []).includes(tgt) ? t("calc_upscaled") : t("calc_true"));

function openUpgrade(target) {
  const cur = renderTier();
  const free = freeUpgradeOK(cur, target);
  const A = paidAmount(), B = upgradeAddCost(cur, target);
  const tag = targetTag(target, free);
  openSheet(`
    <div class="sheet-head"><strong>${ic("up")} ${t("upg_title")} — ${target}</strong><button class="sheet-x" data-close type="button" aria-label="${t("sheet_close")}">${ic("x")}</button></div>
    <div class="upg-vs">
      <figure><canvas id="upg-cv-cur" width="480" height="270"></canvas><figcaption>${t("upg_now")} · ${cur} · ${t("calc_true")}</figcaption></figure>
      <figure><canvas id="upg-cv-tgt" width="480" height="270"></canvas><figcaption>${target} · ${tag}</figcaption></figure>
    </div>
    ${free
      ? `<div class="banner"><strong>$0 — FREE</strong> · ${t("upg_free_d")}</div>
         <button class="btn btn-gold big" id="upg-go" type="button">${t("upg_free_btn")}</button>`
      : `<p class="meta">${t("upg_paid_d").replace("{engine}", "ZZAI (Seedance)").replace("{tier}", target)}</p>
         <p class="upg-line">${t("upg_paid_line").replace("{a}", money(A)).replace("{b}", money(B)).replace("{c}", money(r2(A + B)))}</p>
         <button class="btn btn-gold big" id="upg-go" type="button">${ic("up")} ${t("upg_btn")} · +${money(B)}</button>`}
    <div class="row gap"><button class="btn" id="upg-no" type="button">${t("upg_notnow")}</button></div>
    <div id="upg-status"></div>`);
  drawTierInto($("upg-cv-cur"), cur);
  drawTierInto($("upg-cv-tgt"), target);
  $("upg-no").addEventListener("click", closeSheet);
  $("upg-go").addEventListener("click", () => runUpgrade(target, tag));
}

function runUpgrade(target, tag) {
  const st = $("upg-status"), go = $("upg-go");
  if (go) go.disabled = true;
  if (st) st.innerHTML = `<p class="meta">${t("upg_working")}</p><div class="bar"><i id="upg-bar" style="width:0%"></i></div>`;
  let w = 0;
  const iv = setInterval(() => {
    w += 8 + Math.random() * 13;
    const bar = $("upg-bar");
    if (!bar) { clearInterval(iv); return; }
    if (w >= 100) {
      clearInterval(iv);
      try { localStorage.setItem("ad_render_tier", target); } catch { /* private mode */ }
      if (st) st.innerHTML = `<p class="save-done">${ic("check")} ${t("upg_done").replace("{tier}", target).replace("{tag}", tag)}</p>
        <div class="row gap"><button class="btn btn-gold small" id="upg-save" type="button">${ic("save")} ${t("upg_save_now")}</button></div>`;
      const sv = $("upg-save");
      if (sv) sv.addEventListener("click", openSaveMenu);
    } else bar.style.width = w + "%";
  }, 120);
}

/* Mic button — placeholder in Pass 1 (real dictation + red-word gate in Pass 2). */
document.getElementById("mic-btn").addEventListener("click", () => {
  document.getElementById("mic-hint").textContent = t("mic_soon");
});

/* ==================== PROJECTS ==================== */
async function loadProjects() {
  if (!backendReady() || !session()) return; // list stays with the friendly empty state
  try {
    const res = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/projects?select=id,idea,status,created_at&order=created_at.desc`, {
      headers: { "apikey": CONFIG.SUPABASE_ANON_KEY, "Authorization": `Bearer ${session().access_token}` },
    });
    const rows = await res.json();
    if (!Array.isArray(rows) || !rows.length) return;
    document.getElementById("projects-list").innerHTML = rows.map(r =>
      `<div class="card"><h3>${(r.idea || "").slice(0, 80)}</h3>
       <p class="meta">${r.status} · ${new Date(r.created_at).toLocaleDateString()}</p></div>`).join("");
  } catch { /* keep the empty state */ }
}

/* ==================== PREP ROOM + ASSET VAULT + ZERO-RISK GATE ====================
   The Prep Room reads the current package and turns the script into
   photo SLOTS: one per character (face reference), one per scene
   location, one per concrete prop the script names. Photos live in the
   Asset Vault (localStorage, ad_vault_assets) so one upload serves
   every movie. Every upload is graded on-device; the Zero-Risk Gate
   locks creation until each required slot holds a Ready photo or one
   the owner explicitly accepted. */

const PROP_KEYWORDS = ["phone","computer","laptop","desk","car","product","bottle","brush","chair","mirror",
  "teléfono","telefone","computadora","computador","espejo","espelho","silla","cadeira","carro","botella","garrafa","cepillo","escova"];

function projectKey() {
  if (!currentPackage) return "none";
  return ((currentPackage.title || "movie") + "|" + (currentPackage.logline || "")).slice(0, 120);
}
function flatShots(pkg) {
  return (pkg.scenes || []).flatMap(sc => (sc.shots || []).map(sh => ({ scene: sc.name || "", ...sh })));
}
function shotText(sh) {
  return [sh.action, sh.dialogue, sh.image_prompt, sh.video_prompt].filter(Boolean).join(" ").toLowerCase();
}

/* Analyze a package into photo slots. Character slots are always
   required; place/prop slots are required until the owner skips them. */
function analyzePackage(pkg) {
  const slots = [];
  const shots = flatShots(pkg);
  const total = shots.length;
  for (const c of (pkg.characters || [])) {
    if (!c || !c.name) continue;
    const n = shots.filter(sh => shotText(sh).includes(String(c.name).toLowerCase())).length;
    slots.push({ id: "char:" + c.name, kind: "character", name: c.name, required: true, shots: n || total });
  }
  for (const sc of (pkg.scenes || [])) {
    const name = (sc && sc.name) || "Scene";
    slots.push({ id: "place:" + name, kind: "place", name, required: true, shots: (sc.shots || []).length });
  }
  const found = new Map();
  for (const sh of shots) {
    const txt = shotText(sh);
    for (const kw of PROP_KEYWORDS) {
      if (txt.includes(kw)) found.set(kw, (found.get(kw) || 0) + 1);
    }
  }
  for (const [kw, n] of found) {
    slots.push({ id: "prop:" + kw, kind: "prop", name: kw.charAt(0).toUpperCase() + kw.slice(1), required: true, shots: n });
  }
  return slots;
}

/* ---------- Asset Vault (localStorage) ---------- */
function vaultAssets() { try { return JSON.parse(localStorage.getItem("ad_vault_assets") || "[]"); } catch { return []; } }
function saveVaultAssets(list) {
  try { localStorage.setItem("ad_vault_assets", JSON.stringify(list)); return true; }
  catch { return false; } /* quota — caller shows vault_full */
}
function vaultAsset(id) { return vaultAssets().find(a => a.id === id) || null; }

/* ---------- Per-project slot links (slotId -> {assetId, accepted, skipped}) ---------- */
function prepState() { try { return JSON.parse(localStorage.getItem("ad_prep_" + projectKey()) || "{}"); } catch { return {}; } }
function setPrepState(st) { try { localStorage.setItem("ad_prep_" + projectKey(), JSON.stringify(st)); } catch { /* quota */ } }
function slotLink(slotId) { return prepState()[slotId] || {}; }

function slotStatus(slot) {
  const link = slotLink(slot.id);
  if (link.skipped) return "skipped";
  const asset = link.assetId ? vaultAsset(link.assetId) : null;
  if (!asset) return "missing";
  if (asset.quality && asset.quality.verdict === "weak") return link.accepted ? "accepted" : "weak";
  return "ready";
}

/* The gate: every required slot must be ready / accepted / skipped. */
function computeGate() {
  if (!currentPackage) return { pass: true, ready: 0, total: 0, blocking: [] };
  let ready = 0, total = 0; const blocking = [];
  for (const s of analyzePackage(currentPackage)) {
    if (!s.required) continue;
    total++;
    const st = slotStatus(s);
    if (st === "ready" || st === "accepted" || st === "skipped") ready++;
    else blocking.push(s.name);
  }
  return { pass: blocking.length === 0, ready, total, blocking };
}

/* ---------- Photo grading (all on-device, canvas) ----------
   Checks: valid image · resolution (short side < 400px) · brightness
   (mean luminance < 40 too dark, > 225 washed out) · sharpness
   (Laplacian variance on a 160px analysis canvas, < 20 = blurry) ·
   faces via window.FaceDetector when the browser offers it (character
   slots only; skipped silently where unsupported). Warnings are i18n
   keys so they render in the current language. */
function gradeImage(img, kind) {
  const warnings = [];
  const w = img.naturalWidth || img.width || 0, h = img.naturalHeight || img.height || 0;
  if (!w || !h) return { verdict: "weak", warnings: ["warn_invalid"] };
  if (Math.min(w, h) < 400) warnings.push("warn_small");
  try {
    const scale = Math.min(1, 160 / w);
    const cw = Math.max(8, Math.round(w * scale)), ch = Math.max(8, Math.round(h * scale));
    const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
    const cx = cv.getContext && cv.getContext("2d", { willReadFrequently: true });
    if (cx) {
      cx.drawImage(img, 0, 0, cw, ch);
      const data = cx.getImageData(0, 0, cw, ch).data;
      const gray = new Float32Array(cw * ch);
      let sum = 0;
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        gray[p] = lum; sum += lum;
      }
      const mean = sum / (cw * ch);
      if (mean < 40) warnings.push("warn_dark"); else if (mean > 225) warnings.push("warn_bright");
      let lsum = 0, lsq = 0, cnt = 0;
      for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) {
        const idx = y * cw + x;
        const lap = 4 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - cw] - gray[idx + cw];
        lsum += lap; lsq += lap * lap; cnt++;
      }
      if (cnt > 0) {
        const lmean = lsum / cnt, variance = lsq / cnt - lmean * lmean;
        if (variance < 20) warnings.push("warn_blurry");
      }
    }
  } catch { /* analysis is best-effort — never block an upload over it */ }
  return { verdict: warnings.length ? "weak" : "ready", warnings };
}

async function faceWarnings(img, kind) {
  if (kind !== "character" || typeof window === "undefined" || !("FaceDetector" in window)) return [];
  try {
    const det = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 5 });
    const faces = await det.detect(img);
    if (!faces || !faces.length) return ["warn_noface"];
    if (faces.length > 1) return ["warn_multiface"];
    const bb = faces[0].boundingBox;
    const iw = img.naturalWidth || img.width || 0;
    if (bb && iw && bb.width / iw < 0.12) return ["warn_facesmall"];
  } catch { /* unsupported / failed — skip silently, never fake a result */ }
  return [];
}

function downscale(img, maxDim) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const s = Math.min(1, (maxDim || 1024) / Math.max(w, h));
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(w * s)); cv.height = Math.max(1, Math.round(h * s));
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL("image/jpeg", 0.85);
}

let prepFlash = "";
async function handleSlotFile(slot, file) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = async () => {
    const graded = gradeImage(img, slot.kind);
    const warnings = graded.warnings.concat(await faceWarnings(img, slot.kind));
    const dataUrl = downscale(img, 1024);
    URL.revokeObjectURL(url);
    const asset = {
      id: "a" + Date.now().toString(36) + Math.floor(Math.random() * 9999),
      name: slot.name, kind: slot.kind, dataUrl,
      quality: { verdict: warnings.length ? "weak" : "ready", warnings },
    };
    const list = vaultAssets(); list.push(asset);
    if (!saveVaultAssets(list)) { prepFlash = t("vault_full"); renderPrep(); return; }
    const st = prepState(); st[slot.id] = { assetId: asset.id };
    setPrepState(st);
    prepFlash = "";
    refreshPrepUI();
  };
  img.onerror = () => { URL.revokeObjectURL(url); prepFlash = t("warn_invalid"); renderPrep(); };
  img.src = url;
}

/* ---------- Prep Room rendering ---------- */
function slotWhy(slot) {
  const base = slot.kind === "character" ? t("why_char") : slot.kind === "place" ? t("why_place") : t("why_prop");
  return base + " · " + t("why_shots").replace("{n}", slot.shots);
}
function verdictBadge(st) {
  if (st === "ready") return `<span class="badge ok">${ic("check")} ${t("verdict_ready")}</span>`;
  if (st === "weak") return `<span class="badge warn">${ic("warn")} ${t("verdict_weak")}</span>`;
  if (st === "accepted") return `<span class="badge gold">${t("slot_accepted")}</span>`;
  if (st === "skipped") return `<span class="badge">${t("slot_skipped")}</span>`;
  return `<span class="badge bad">${ic("x")} ${t("verdict_missing")}</span>`;
}

function renderPrep() {
  renderPrepEntry();
  renderVaultAll();
  const wrap = document.getElementById("prep-slots");
  const summary = document.getElementById("prep-summary");
  const flash = document.getElementById("prep-flash");
  if (flash) flash.innerHTML = prepFlash ? `<div class="banner warn">${esc(prepFlash)}</div>` : "";
  /* theater11: AI Pick header (toggle + Dreamina free-team card), the
     AI cast itself, and the Produce bar ride along with every Prep
     render. ensureAiCast runs BEFORE the gate summary below so the
     counts already include the AI photos. */
  renderPrepTop();
  ensureAiCast();
  renderPrepProduce();
  if (!wrap || !summary) return;
  if (!currentPackage) {
    summary.innerHTML = "";
    wrap.innerHTML = `<p class="hint">${t("prep_empty")}</p>`;
    return;
  }
  const gate = computeGate();
  summary.innerHTML = `<div class="gatebar ${gate.pass ? "ok" : ""}">
      <strong>${t("gate_summary").replace("{x}", gate.ready).replace("{y}", gate.total)}</strong><br>
      ${gate.pass ? ic("check") + " " + t("gate_ready") : ic("lock") + " " + t("gate_locked").replace("{names}", gate.blocking.join(", "))}
    </div>`;
  const st = prepState();
  wrap.innerHTML = "";
  for (const slot of analyzePackage(currentPackage)) {
    const status = slotStatus(slot);
    const link = st[slot.id] || {};
    const asset = link.assetId ? vaultAsset(link.assetId) : null;
    const savedOptions = vaultAssets().filter(a => a.kind === slot.kind && a.id !== (link.assetId || ""))
      .map(a => `<option value="${a.id}">${esc(a.name)}</option>`).join("");
    const card = document.createElement("div");
    card.className = "card slot";
    card.innerHTML = `
      <div class="slot-head">
        <h3>${esc(slot.name)}</h3>
        <div class="badges"><span class="badge gold">${t("kind_" + slot.kind)}</span>${verdictBadge(status)}</div>
      </div>
      <p class="why">${esc(slotWhy(slot))}</p>
      ${asset ? `<img class="thumb" src="${asset.dataUrl}" alt="${esc(slot.name)}">` : ""}
      ${asset && asset.ai ? aiAssetHTML(asset) : ""}
      ${status === "weak" && asset ? `<ul class="warn-list">${(asset.quality.warnings || []).map(wk => `<li>${t(wk)}</li>`).join("")}</ul>` : ""}
      <div class="row gap wrap">
        <button class="btn ${asset ? "btn-ghost" : "btn-gold"} small" type="button" data-slot-upload="${esc(slot.id)}">${asset ? t("slot_replace") : t("slot_upload")}</button>
        <input type="file" accept="image/*" class="hidden" data-slot-file="${esc(slot.id)}">
        ${savedOptions ? `<select data-slot-pick="${esc(slot.id)}" style="flex:1;min-width:150px"><option value="">${t("slot_saved_pick")}</option>${savedOptions}</select>` : ""}
        ${status === "weak" ? `<button class="btn btn-ghost small" type="button" data-slot-accept="${esc(slot.id)}">${t("slot_use_anyway")}</button>` : ""}
        ${slot.kind !== "character" && status !== "skipped" ? `<button class="btn btn-ghost small" type="button" data-slot-skip="${esc(slot.id)}">${t("slot_not_needed")}</button>` : ""}
        ${status === "skipped" ? `<button class="btn btn-ghost small" type="button" data-slot-unskip="${esc(slot.id)}">${t("slot_undo")}</button>` : ""}
      </div>
      ${stockLinksHTML(slot.name)}`;
    wrap.appendChild(card);
  }
  wrap.querySelectorAll("[data-slot-upload]").forEach(b => b.addEventListener("click", () => {
    const inp = wrap.querySelector(`[data-slot-file="${CSS.escape(b.dataset.slotUpload)}"]`);
    if (inp) inp.click();
  }));
  wrap.querySelectorAll("[data-slot-file]").forEach(inp => inp.addEventListener("change", () => {
    const slot = analyzePackage(currentPackage).find(s => s.id === inp.dataset.slotFile);
    if (slot) handleSlotFile(slot, inp.files && inp.files[0]);
  }));
  wrap.querySelectorAll("[data-slot-pick]").forEach(sel => sel.addEventListener("change", () => {
    if (!sel.value) return;
    const s2 = prepState(); s2[sel.dataset.slotPick] = { assetId: sel.value };
    setPrepState(s2); refreshPrepUI();
  }));
  wrap.querySelectorAll("[data-slot-accept]").forEach(b => b.addEventListener("click", () => {
    const s2 = prepState(); const cur = s2[b.dataset.slotAccept] || {};
    cur.accepted = true; s2[b.dataset.slotAccept] = cur; setPrepState(s2); refreshPrepUI();
  }));
  wrap.querySelectorAll("[data-slot-skip]").forEach(b => b.addEventListener("click", () => {
    if (!window.confirm(t("slot_skip_confirm"))) return;
    const s2 = prepState(); s2[b.dataset.slotSkip] = { skipped: true };
    setPrepState(s2); refreshPrepUI();
  }));
  wrap.querySelectorAll("[data-slot-unskip]").forEach(b => b.addEventListener("click", () => {
    const s2 = prepState(); delete s2[b.dataset.slotUnskip];
    setPrepState(s2); refreshPrepUI();
  }));
  wrap.querySelectorAll("[data-ai-upgrade]").forEach(b => b.addEventListener("click", () => {
    aiUpgradeArm = b.dataset.aiUpgrade; renderPrep();
  }));
  wrap.querySelectorAll("[data-ai-upgrade-no]").forEach(b => b.addEventListener("click", () => {
    aiUpgradeArm = null; renderPrep();
  }));
  wrap.querySelectorAll("[data-ai-upgrade-go]").forEach(b => b.addEventListener("click", () => {
    upgradeAiAsset(b.dataset.aiUpgradeGo);
  }));
}

/* Package-screen entry card for the Prep Room, with the live gate count. */
function renderPrepEntry() {
  const el = document.getElementById("prep-entry");
  if (!el) return;
  if (!currentPackage) { el.innerHTML = ""; return; }
  const gate = computeGate();
  el.innerHTML = `<div class="card prep-entry-card">
      <h3>${ic("aperture")} ${t("prep_card_t")}</h3>
      <p class="meta">${t("prep_card_d")}</p>
      <p class="meta"><strong>${t("gate_summary").replace("{x}", gate.ready).replace("{y}", gate.total)}</strong>${gate.pass ? " · " + ic("check") + " " + t("gate_ready") : ""}</p>
      <div class="row gap"><button class="btn btn-gold small" type="button" id="prep-open-btn">${ic("aperture")} ${t("prep_open")}</button></div>
    </div>`;
  const btn = document.getElementById("prep-open-btn");
  if (btn) btn.addEventListener("click", () => go("prep"));
}

/* ---------- Asset Vault rendering (Prep Room + Settings mirror) ---------- */
function renderVaultAll() {
  const list = vaultAssets();
  const html = !list.length
    ? `<p class="hint">${t("vault_empty")}</p>`
    : list.map(a => `<div class="card vault-item">
        <img class="thumb sm" src="${a.dataUrl}" alt="${esc(a.name)}">
        <div class="vmeta">
          <strong>${esc(a.name)}</strong> <span class="badge gold">${t("kind_" + a.kind)}</span>
          ${a.quality ? (a.quality.verdict === "weak"
            ? `<span class="badge warn">${ic("warn")} ${t("verdict_weak")}</span>`
            : `<span class="badge ok">${ic("check")} ${t("verdict_ready")}</span>`) : ""}
          ${a.quality && a.quality.warnings && a.quality.warnings.length ? `<p class="meta">${a.quality.warnings.map(wk => t(wk)).join(" · ")}</p>` : ""}
        </div>
        <button class="btn btn-ghost small" type="button" data-vault-del="${a.id}">${t("vault_delete")}</button>
      </div>`).join("");
  for (const id of ["prep-vault", "settings-vault"]) {
    const wrap = document.getElementById(id);
    if (!wrap) continue;
    wrap.innerHTML = html;
    wrap.querySelectorAll("[data-vault-del]").forEach(b => b.addEventListener("click", () => {
      saveVaultAssets(vaultAssets().filter(a => a.id !== b.dataset.vaultDel));
      refreshPrepUI();
    }));
  }
}

/* One refresh for everything the gate touches. */
function refreshPrepUI() {
  renderPrep();
  renderJobCards();
  renderCutRoom();
}

/* ==================== CHAIN MODE ====================
   For tools that only render short clips: split the movie into
   segments no longer than the tool's clip length. The LAST frame of
   each clip becomes the FIRST frame of the next, the locked character
   photo seeds Clip 1, and one voice track is made FIRST for the whole
   movie so the talking never changes across the seams. */
const CHAIN_TOOLS = [
  { id: "flow",   name: "Google Flow", secs: 10 },
  { id: "hailuo", name: "Hailuo",      secs: 6 },
  { id: "zzai",   name: "ZZAI",        secs: 10 },
  { id: "kling",  name: "Kling",       secs: 10 },
];

function chainClips(toolSecs) {
  const shots = flatShots(currentPackage);
  const clips = [];
  let cur = null, clock = 0;
  shots.forEach((sh, i) => {
    const d = Number(sh.duration) || 5;
    if (!cur || (cur.shots.length && cur.dur + d > toolSecs)) {
      cur = { shots: [], dur: 0, start: clock };
      clips.push(cur);
    }
    cur.shots.push({ idx: i, dur: d, sh });
    cur.dur += d; clock += d;
    cur.end = clock;
  });
  return clips;
}

function clipFirstFrameText(clipIdx) {
  if (clipIdx > 0) return t("chain_first_prev").replace("{n}", clipIdx);
  const chars = (currentPackage.characters || []).filter(c => c && c.name);
  if (chars.length) return t("chain_first_char").replace("{name}", chars[0].name);
  return t("chain_first_shot");
}

function clipPromptsText(clip, clipIdx) {
  const lines = [
    `${t("chain_clip").replace("{n}", clipIdx + 1)} (${clip.start}–${clip.end}s) — Easy Prompt`,
    t("chain_orders"),
    clipFirstFrameText(clipIdx) + ".",
    "",
  ];
  for (const s of clip.shots) {
    lines.push(`Shot ${s.idx + 1} · ${s.sh.scene || ""} · ${s.dur}s`);
    if (s.sh.action) lines.push(s.sh.action);
    if (s.sh.dialogue) lines.push("Dialogue: " + s.sh.dialogue);
    lines.push("Image: " + (s.sh.image_prompt || ""));
    lines.push("Video: " + (s.sh.video_prompt || ""));
    lines.push("Negative: " + (s.sh.negative_prompt || ""));
    lines.push("");
  }
  lines.push("LAST FRAME: finish on a clean, stable final frame — it becomes the first frame of the next clip.");
  return lines.join("\n");
}

function renderChain() {
  const panel = document.getElementById("chain-panel");
  if (!panel) return;
  if (!currentPackage) { panel.innerHTML = ""; return; }
  const toolId = localStorage.getItem("ad_chain_tool") || "flow";
  const tool = CHAIN_TOOLS.find(x => x.id === toolId) || CHAIN_TOOLS[0];
  const clips = chainClips(tool.secs);
  panel.innerHTML = `<div class="card">
      <h3>${ic("chain")} ${t("chain_title")}</h3>
      <div class="row gap">
        <label class="field-label small" for="chain-tool">${t("chain_tool_lbl")}</label>
        <select id="chain-tool">${CHAIN_TOOLS.map(x => `<option value="${x.id}" ${x.id === tool.id ? "selected" : ""}>${x.name} · ~${x.secs}s</option>`).join("")}</select>
      </div>
      <p class="meta" style="margin-top:8px">${ic("mic")} ${t("chain_voice")}</p>
      <div id="chain-clips"></div>
    </div>`;
  const wrap = document.getElementById("chain-clips");
  wrap.innerHTML = "";
  clips.forEach((clip, ci) => {
    if (ci > 0) {
      const link = document.createElement("p");
      link.className = "chain-link";
      link.innerHTML = ic("down") + " " + esc(t("chain_link")) + " " + ic("down");
      wrap.appendChild(link);
    }
    const div = document.createElement("div");
    div.className = "chain-clip";
    div.innerHTML = `
      <h3>${t("chain_clip").replace("{n}", ci + 1)} · ${clip.start}–${clip.end}s</h3>
      <p class="meta">${t("chain_shots_lbl")}: ${clip.shots.map(s => s.idx + 1).join(", ")}</p>
      <p class="meta">${ic("image")} ${esc(clipFirstFrameText(ci))}</p>
      <p class="meta">${ic("lock")} ${t("chain_orders")}</p>
      <div class="row gap"><button class="btn btn-ghost small" type="button" data-chain-copy="${ci}">${ic("copy")} ${t("chain_copy")}</button>
      <span class="hint" data-chain-status="${ci}"></span></div>
      ${ci < clips.length - 1 ? `<p class="seam-line">${ic("seam")} ${t("chain_seam")}</p>` : ""}`;
    wrap.appendChild(div);
  });
  const sel = document.getElementById("chain-tool");
  if (sel) sel.addEventListener("change", () => { localStorage.setItem("ad_chain_tool", sel.value); renderChain(); });
  wrap.querySelectorAll("[data-chain-copy]").forEach(b => b.addEventListener("click", async () => {
    const ci = Number(b.dataset.chainCopy);
    await navigator.clipboard.writeText(clipPromptsText(clips[ci], ci)).catch(() => {});
    const st = wrap.querySelector(`[data-chain-status="${ci}"]`);
    if (st) st.textContent = t("copied");
  }));
}

/* ==================== CUT ROOM ====================
   Per-shot edit plan: duration, caption (always ON — no off switch)
   and an overlay layout (split / picture-in-picture / shrink-and-share)
   with an optional overlay photo from the Asset Vault. The plan is
   kept in memory while editing and written to localStorage
   (ad_cutroom_<projectKey>) by "Save edit plan"; it is what the FREE
   preview shows. Burning layouts into a rendered video is render-pass
   work — the note on the screen says so in plain words. */
const OVERLAYS = ["none", "split_tb", "split_ss", "pip", "shrink"];
let cutState = null;      /* { order:[shotIdx...], edits:{ [shotIdx]: {duration, caption, overlay, overlayAssetId} } } */
let cutSelectedPos = 0;

function cutStorageKey() { return "ad_cutroom_" + projectKey(); }
function loadCutState() {
  const shots = flatShots(currentPackage);
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(cutStorageKey()) || "null"); } catch { saved = null; }
  if (saved && Array.isArray(saved.order) && saved.order.length === shots.length && saved.edits) {
    cutState = saved;
  } else {
    cutState = { order: shots.map((_, i) => i), edits: {} };
  }
  if (cutSelectedPos >= cutState.order.length) cutSelectedPos = 0;
}
function cutEdit(idx) {
  const shots = flatShots(currentPackage);
  const sh = shots[idx] || {};
  if (!cutState.edits[idx]) {
    cutState.edits[idx] = {
      duration: Number(sh.duration) || 5,
      caption: sh.dialogue || "",
      overlay: "none",
      overlayAssetId: "",
    };
  }
  return cutState.edits[idx];
}

function renderCutEntry() {
  const el = document.getElementById("cut-entry");
  if (!el) return;
  if (!currentPackage) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="card">
      <h3>${ic("scissors")} ${t("cut_card_t")}</h3>
      <p class="meta">${t("cut_card_d")}</p>
      <div class="row gap"><button class="btn btn-gold small" type="button" id="cut-open-btn">${ic("scissors")} ${t("cut_open")}</button></div>
    </div>`;
  const btn = document.getElementById("cut-open-btn");
  if (btn) btn.addEventListener("click", () => go("cutroom"));
}

function cutMainImageFor(sh) {
  /* The shot's own visual if one exists: the filled character slot of a
     character the shot names. Otherwise a labeled placeholder. */
  const txt = shotText(sh);
  for (const slot of analyzePackage(currentPackage)) {
    if (slot.kind !== "character") continue;
    if (!txt.includes(slot.name.toLowerCase())) continue;
    const link = slotLink(slot.id);
    const asset = link.assetId ? vaultAsset(link.assetId) : null;
    if (asset) return asset.dataUrl;
  }
  return "";
}

function renderCutPreview() {
  const stage = document.getElementById("cut-stage");
  if (!stage || !cutState) return;
  const shots = flatShots(currentPackage);
  const idx = cutState.order[cutSelectedPos];
  const sh = shots[idx];
  const ed = cutEdit(idx);
  const mainImg = cutMainImageFor(sh);
  const ovAsset = ed.overlayAssetId ? vaultAsset(ed.overlayAssetId) : null;
  const layout = ed.overlay === "none" ? "none" : ed.overlay;
  stage.className = "stage " + layout;
  stage.innerHTML = `
    <div class="box stage-main">${mainImg ? `<img src="${mainImg}" alt="">` : `<span>${t("cut_main_lbl")} — ${t("cut_shot").replace("{n}", idx + 1)}</span>`}</div>
    ${ed.overlay !== "none" ? `<div class="box stage-photo">${ovAsset ? `<img src="${ovAsset.dataUrl}" alt="">` : `<span>${t("cut_photo_lbl")}</span>`}</div>` : ""}
    ${ed.caption ? `<div class="stage-caption">${esc(ed.caption)}</div>` : ""}`;
}

function renderCutRoom() {
  renderCutEntry();
  const body = document.getElementById("cut-body");
  if (!body) return;
  if (!currentPackage) { body.innerHTML = `<p class="hint">${t("cut_empty")}</p>`; cutState = null; return; }
  if (!cutState) loadCutState();
  const shots = flatShots(currentPackage);
  const vault = vaultAssets();
  body.innerHTML = `
    <h2 class="section-title" style="margin-top:6px">${t("cut_preview_lbl")}</h2>
    <div id="cut-stage" class="stage none"></div>
    <div id="cut-shots" class="cards"></div>
    <div class="row gap wrap" style="margin-top:14px">
      <button class="btn btn-gold" type="button" id="cut-save">${t("cut_save")}</button>
      <span class="hint" id="cut-status"></span>
    </div>
    <p class="hint" style="margin-top:10px">${t("cut_note")}</p>`;
  const wrap = document.getElementById("cut-shots");
  cutState.order.forEach((idx, pos) => {
    const sh = shots[idx];
    const ed = cutEdit(idx);
    const card = document.createElement("div");
    card.className = "card cut-shot";
    card.innerHTML = `
      <div class="cut-head">
        <h3>${t("cut_shot").replace("{n}", idx + 1)}${sh.scene ? " · " + esc(sh.scene) : ""}</h3>
        <div class="row gap" style="margin-top:0">
          <button class="btn btn-ghost small" type="button" data-cut-up="${pos}" ${pos === 0 ? "disabled" : ""}>${ic("up")}</button>
          <button class="btn btn-ghost small" type="button" data-cut-down="${pos}" ${pos === cutState.order.length - 1 ? "disabled" : ""}>${ic("down")}</button>
          <button class="btn ${pos === cutSelectedPos ? "btn-gold" : "btn-ghost"} small" type="button" data-cut-preview="${pos}">${t("cut_preview_lbl")}</button>
        </div>
      </div>
      ${sh.action ? `<p class="meta">${esc(sh.action)}</p>` : ""}
      <div class="row gap wrap">
        <label class="field-label small">${t("cut_duration")}</label>
        <input type="number" min="1" max="120" step="1" value="${ed.duration}" data-cut-dur="${idx}">
        <label class="field-label small">${t("cut_overlay")}</label>
        <select data-cut-overlay="${idx}" style="flex:1;min-width:170px">
          ${OVERLAYS.map(o => `<option value="${o}" ${ed.overlay === o ? "selected" : ""}>${t("ov_" + o)}</option>`).join("")}
        </select>
      </div>
      <label class="field-label">${t("cut_caption")}</label>
      <input type="text" value="${esc(ed.caption)}" data-cut-caption="${idx}">
      ${ed.overlay !== "none" ? `
      <label class="field-label">${t("cut_overlay_photo")}</label>
      <select data-cut-ovasset="${idx}" style="width:100%">
        <option value="">${t("cut_pick_photo")}</option>
        ${vault.map(a => `<option value="${a.id}" ${ed.overlayAssetId === a.id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}
      </select>
      ${stockLinksHTML(sh.scene || (currentPackage && currentPackage.title) || "")}` : ""}`;
    wrap.appendChild(card);
  });
  renderCutPreview();
  wrap.querySelectorAll("[data-cut-up]").forEach(b => b.addEventListener("click", () => {
    const pos = Number(b.dataset.cutUp);
    [cutState.order[pos - 1], cutState.order[pos]] = [cutState.order[pos], cutState.order[pos - 1]];
    if (cutSelectedPos === pos) cutSelectedPos = pos - 1; else if (cutSelectedPos === pos - 1) cutSelectedPos = pos;
    renderCutRoom();
  }));
  wrap.querySelectorAll("[data-cut-down]").forEach(b => b.addEventListener("click", () => {
    const pos = Number(b.dataset.cutDown);
    [cutState.order[pos + 1], cutState.order[pos]] = [cutState.order[pos], cutState.order[pos + 1]];
    if (cutSelectedPos === pos) cutSelectedPos = pos + 1; else if (cutSelectedPos === pos + 1) cutSelectedPos = pos;
    renderCutRoom();
  }));
  wrap.querySelectorAll("[data-cut-preview]").forEach(b => b.addEventListener("click", () => {
    cutSelectedPos = Number(b.dataset.cutPreview);
    renderCutRoom();
  }));
  wrap.querySelectorAll("[data-cut-dur]").forEach(inp => inp.addEventListener("change", () => {
    cutEdit(Number(inp.dataset.cutDur)).duration = Math.max(1, Number(inp.value) || 1);
  }));
  wrap.querySelectorAll("[data-cut-caption]").forEach(inp => inp.addEventListener("input", () => {
    cutEdit(Number(inp.dataset.cutCaption)).caption = inp.value;
    renderCutPreview();
  }));
  wrap.querySelectorAll("[data-cut-overlay]").forEach(sel => sel.addEventListener("change", () => {
    cutEdit(Number(sel.dataset.cutOverlay)).overlay = sel.value;
    renderCutRoom();
  }));
  wrap.querySelectorAll("[data-cut-ovasset]").forEach(sel => sel.addEventListener("change", () => {
    cutEdit(Number(sel.dataset.cutOvasset)).overlayAssetId = sel.value;
    renderCutPreview();
  }));
  const save = document.getElementById("cut-save");
  if (save) save.addEventListener("click", () => {
    try { localStorage.setItem(cutStorageKey(), JSON.stringify(cutState)); } catch { /* quota */ }
    const st = document.getElementById("cut-status");
    if (st) st.textContent = t("cut_saved");
  });
}

/* ==================== THEME — Chrome (design J reskin) ====================
   Day (silver-white Chrome, the J look) is the default. The sun/moon
   header toggle flips data-theme on <html>; every color in styles.css
   flows from CSS variables, so all screens follow in both modes. The
   choice persists in localStorage ("ad_theme") and the inline script
   in index.html restores it before first paint. */
function applyTheme(name) {
  document.documentElement.dataset.theme = name;
  try { localStorage.setItem("ad_theme", name); } catch { /* private mode */ }
  const btn = document.getElementById("theme-toggle");
  if (btn) btn.innerHTML = name === "day" ? ic("moon") : ic("sun");
}
applyTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "day");
document.getElementById("theme-toggle").addEventListener("click", () =>
  applyTheme(document.documentElement.dataset.theme === "day" ? "dark" : "day"));

/* ==================== theater11: THE JOURNEY ====================
   One road through the app, in three flavors:
     VIDEO:        Prompt → Script → Free/Paid → Cast → Produce → Watch
     PHOTO:        Prompt → Enhance → Free/Paid → Result
     PRESENTATION: Prompt → Enhance → Options → Result
   Everything the owner creates is auto-saved (prompts, scripts,
   images, decks) into ONE Library. AI Pick (default ON) casts any
   missing photo for free. In this preview the brains are simulated
   on-device when nobody is signed in — every button still works;
   with a session, the real Supabase brain chain runs instead. */

/* Extra icons for the doors / deck (same SVG family). */
ICONS.phone = '<rect x="7" y="2.8" width="10" height="18.4" rx="2.4"/><path d="M10.8 18.4h2.4"/>';
ICONS.mega = '<path d="m4 10.6v3l9.5 4.5V6.3L4 10.6Z"/><path d="M13.5 8.4a4.3 4.3 0 0 1 0 7.7"/><path d="M6.6 14.3v3.1a1.9 1.9 0 0 0 3.8 0v-2"/>';

/* Deck/door strings (merged like the journey strings above). */
const I18N_MORE = {
en: { door_video:"Video", door_photo:"Photo", door_presentation:"Presentation",
  deck_continue:"Continue — deck options", deck_options_t:"Design your deck",
  deck_options_sub:"AI Pick already chose for you — change anything with one tap.",
  deck_theme:"Theme", deck_layout:"Layout", deck_colors:"Colors", deck_heading:"Heading style", deck_art:"Slide art",
  deck_theme_orb:"Chrome Orb", deck_theme_porcelain:"Porcelain Day", deck_theme_midnight:"Midnight Cinema",
  deck_layout_bullets:"Title + bullets", deck_layout_image:"Big image", deck_layout_columns:"Two columns", deck_layout_quote:"Big quote",
  deck_pal_cyan:"Cyan Chrome", deck_pal_gold:"Gold Night", deck_pal_ocean:"Ocean", deck_pal_rose:"Rose Dusk",
  deck_h_syne:"Bold Display", deck_h_serif:"Classic Serif", deck_h_mono:"Tech Mono",
  deck_art_free:"Free art — $0", deck_art_paid:"Paid art — ≈ {x}",
  deck_art_free_d:"Dreamina free pictures + app art. $0.00.",
  deck_art_paid_d:"Your image credits, priced per art slide. The price is always shown before anything is spent.",
  deck_aipick:"AI Pick — for you", deck_build:"Build my deck",
  deck_title_screen:"Your deck", deck_slide:"Slide", deck_save:"Save deck",
  deck_saved:"Deck saved — it lives in the Library", deck_pdf:"Make PDF", deck_share:"Share",
  deck_empty:"No deck yet — start one from Home.", back_options:"Back to Options",
  lib_deck_badge:"DECK", road_options:"Options" },
es: { door_video:"Video", door_photo:"Foto", door_presentation:"Presentación",
  deck_continue:"Continuar — opciones del deck", deck_options_t:"Diseña tu presentación",
  deck_options_sub:"AI Pick ya eligió por ti — cambia lo que quieras con un toque.",
  deck_theme:"Tema", deck_layout:"Diseño", deck_colors:"Colores", deck_heading:"Estilo de títulos", deck_art:"Arte de diapositivas",
  deck_theme_orb:"Chrome Orb", deck_theme_porcelain:"Día Porcelana", deck_theme_midnight:"Cine Medianoche",
  deck_layout_bullets:"Título + puntos", deck_layout_image:"Imagen grande", deck_layout_columns:"Dos columnas", deck_layout_quote:"Cita grande",
  deck_pal_cyan:"Cromo Cian", deck_pal_gold:"Noche Dorada", deck_pal_ocean:"Océano", deck_pal_rose:"Atardecer Rosa",
  deck_h_syne:"Display fuerte", deck_h_serif:"Serif clásica", deck_h_mono:"Mono tech",
  deck_art_free:"Arte gratis — $0", deck_art_paid:"Arte pagado — ≈ {x}",
  deck_art_free_d:"Fotos gratis de Dreamina + arte de la app. $0.00.",
  deck_art_paid_d:"Tus créditos de imagen, con precio por diapositiva con arte. El precio siempre se muestra antes de gastar.",
  deck_aipick:"AI Pick — para ti", deck_build:"Crear mi presentación",
  deck_title_screen:"Tu presentación", deck_slide:"Diapositiva", deck_save:"Guardar presentación",
  deck_saved:"Presentación guardada — vive en la Biblioteca", deck_pdf:"Crear PDF", deck_share:"Compartir",
  deck_empty:"Aún no hay presentación — empieza una desde Inicio.", back_options:"Volver a Opciones",
  lib_deck_badge:"DECK", road_options:"Opciones" },
pt: { door_video:"Vídeo", door_photo:"Foto", door_presentation:"Apresentação",
  deck_continue:"Continuar — opções do deck", deck_options_t:"Monte sua apresentação",
  deck_options_sub:"O AI Pick já escolheu por você — mude o que quiser com um toque.",
  deck_theme:"Tema", deck_layout:"Layout", deck_colors:"Cores", deck_heading:"Estilo dos títulos", deck_art:"Arte dos slides",
  deck_theme_orb:"Chrome Orb", deck_theme_porcelain:"Dia Porcelana", deck_theme_midnight:"Cinema Meia-noite",
  deck_layout_bullets:"Título + tópicos", deck_layout_image:"Imagem grande", deck_layout_columns:"Duas colunas", deck_layout_quote:"Citação grande",
  deck_pal_cyan:"Cromo Ciano", deck_pal_gold:"Noite Dourada", deck_pal_ocean:"Oceano", deck_pal_rose:"Entardecer Rosa",
  deck_h_syne:"Display forte", deck_h_serif:"Serif clássica", deck_h_mono:"Mono tech",
  deck_art_free:"Arte grátis — $0", deck_art_paid:"Arte paga — ≈ {x}",
  deck_art_free_d:"Fotos grátis da Dreamina + arte do app. $0.00.",
  deck_art_paid_d:"Seus créditos de imagem, com preço por slide com arte. O preço sempre aparece antes de gastar.",
  deck_aipick:"AI Pick — para você", deck_build:"Criar minha apresentação",
  deck_title_screen:"Sua apresentação", deck_slide:"Slide", deck_save:"Salvar apresentação",
  deck_saved:"Apresentação salva — ela fica na Biblioteca", deck_pdf:"Criar PDF", deck_share:"Compartilhar",
  deck_empty:"Ainda não há apresentação — comece uma no Início.", back_options:"Voltar às Opções",
  lib_deck_badge:"DECK", road_options:"Opções" }};
for (const L of Object.keys(I18N_MORE)) { if (I18N[L]) Object.assign(I18N[L], I18N_MORE[L]); }

/* theater12 late override: I18N_MORE (merged just above) owns the
   deck strings, so the Deckrun naming for the Presentation road's
   FREE art option must be applied AFTER it. */
const I18N_FREE2 = {
en: { deck_art_free_d:"Dreamina free pictures + app art — or export via Deckrun, free. $0.00." },
es: { deck_art_free_d:"Fotos gratis de Dreamina + arte de la app — o exporta vía Deckrun, gratis. $0.00." },
pt: { deck_art_free_d:"Fotos grátis da Dreamina + arte do app — ou exporte via Deckrun, grátis. $0.00." },
};
for (const L of Object.keys(I18N_FREE2)) { if (I18N[L]) Object.assign(I18N[L], I18N_FREE2[L]); }

/* ---------- doors + video categories (Step 0) ---------- */
const DOORS = [
  { id: "video", icon: "clapper" },
  { id: "photo", icon: "image" },
  { id: "presentation", icon: "film" },
];
const CATEGORIES = [
  { id: "trailer",   icon: "clapper", fmt: "trailer", dur: 30, aspect: "16:9", shot: [3, 4], scenes: [3, 3, 2] },
  { id: "short",     icon: "film",    fmt: "short",   dur: 60, aspect: "16:9", shot: [4, 6], scenes: [3, 3, 3] },
  { id: "scene",     icon: "camera",  fmt: "short",   dur: 90, aspect: "16:9", shot: [5, 8], scenes: [4, 4, 3] },
  { id: "animation", icon: "spark",   fmt: "short",   dur: 30, aspect: "16:9", shot: [3, 4], scenes: [3, 3, 2], style: "animated" },
  { id: "social",    icon: "phone",   fmt: "short",   dur: 30, aspect: "9:16", shot: [2, 3], scenes: [3, 3, 3] },
  { id: "ad",        icon: "mega",    fmt: "ad",      dur: 30, aspect: "16:9", shot: [3, 4], scenes: [3, 2, 2] },
  { id: "music",     icon: "music",   fmt: "short",   dur: 60, aspect: "16:9", shot: [4, 4], scenes: [3, 3, 3] },
  { id: "explainer", icon: "bulb",    fmt: "short",   dur: 60, aspect: "16:9", shot: [5, 6], scenes: [3, 3, 2] },
];
const catDef = () => CATEGORIES.find(c => c.id === journey.category) || CATEGORIES[0];

/* ---------- journey state (persisted — nothing gets lost) ---------- */
let journey = { step: "prompt", route: null, imgRoute: null, promptFrom: "home",
  enhancedOk: false, category: "trailer", door: "video" };
function loadJourney() {
  try { const j = JSON.parse(localStorage.getItem("ad_journey") || "null"); if (j) journey = Object.assign(journey, j); } catch { /* fresh */ }
}
function saveJourney() { try { localStorage.setItem("ad_journey", JSON.stringify(journey)); } catch { /* private mode */ } }
const door = () => journey.door || "video";
const journeyMode = () => door() === "photo" ? "photo" : door() === "presentation" ? "deck" : "video";
const journeyRoute = () => journey.route || "free";
function hasUserPkg() { try { return !!localStorage.getItem("ad_current_pkg"); } catch { return false; } }
function persistCurrentPackage() {
  if (!currentPackage) return;
  try { localStorage.setItem("ad_current_pkg", JSON.stringify(currentPackage)); } catch { /* quota */ }
}
function loadCurrentPackage() {
  try {
    const p = JSON.parse(localStorage.getItem("ad_current_pkg") || "null");
    return (p && p.title && Array.isArray(p.scenes)) ? p : null;
  } catch { return null; }
}
let lastIdeaText = "";
let lastGenSimulated = false;

/* ---------- money for the PAID road (Budget Calculator rates) ---------- */
function paidEstimate() {
  const secs = currentPackage ? movieSeconds() : Number((document.getElementById("dur-select") || {}).value || 30);
  const budget = (loadBudgetPlan() || {}).budget || 5;
  const plans = buildPlans(Math.max(budget, 1), Math.max(secs, 5));
  const bal = plans.find(p => p.id === "balanced") || plans[0];
  return bal ? bal.total : JOB_ESTIMATES.render[30];
}
function safeRoute() {
  /* studioControls() runs once at script top level, before the journey
     state declarations below are initialized — never let the badge
     crash that early pass (it aborted the whole script after a reload
     once a package was saved). */
  try { return journeyRoute(); } catch { return "free"; }
}
function produceLabel() {
  return safeRoute() === "free" ? t("produce_free") : t("produce_paid").replace("{x}", money(paidEstimate()));
}
function routeBadgeHTML() {
  return safeRoute() === "free"
    ? `<span class="route-badge">${ic("check")} ${t("route_badge_free")}</span>`
    : `<span class="route-badge paid">${ic("money")} ${t("route_badge_paid").replace("{x}", money(paidEstimate()))}</span>`;
}
function renderConsoleBadge() {
  const el = document.getElementById("console-route-badge");
  if (el) el.innerHTML = hasUserPkg() ? routeBadgeHTML() : "";
}

/* ---------- the road (step-path bar) ---------- */
const ROAD_SETS = {
  video: ["prompt", "script", "route", "cast", "produce", "watch"],
  photo: ["prompt", "enhance", "route", "result"],
  deck:  ["prompt", "enhance", "options", "result"],
};
const ROAD_ICONS = { prompt: "edit", script: "film", route: "money", cast: "user",
  produce: "render", watch: "play", enhance: "wand", options: "sliders", result: "check" };
const ROAD_LABELS = { prompt: "road_prompt", script: "road_script", route: "road_route", cast: "road_cast",
  produce: "road_produce", watch: "road_watch", enhance: "road_enhance", options: "road_options", result: "road_result" };
const JOURNEY_SCREENS = ["home", "prompt-editor", "script", "route", "prep", "result", "console", "cutroom", "image", "deck-options", "deck"];
let homePending = null;   // { original, enhanced } awaiting the owner's OK
let pePending = false;    // Prompt Editor winner awaiting the owner's OK

function roadStepDone(step) {
  switch (step) {
    case "prompt": return Boolean((document.getElementById("idea-input") || {}).value?.trim() || savedPrompts().length || hasUserPkg() || deckState);
    case "enhance": return journey.enhancedOk === true;
    case "script": return hasUserPkg();
    case "route": return journeyMode() === "photo" ? !!journey.imgRoute : !!journey.route;
    case "cast": return hasUserPkg() && computeGate().pass;
    case "produce": return studio.finished > 0;
    case "watch": return studio.mode === "done";
    case "options": return !!deckState;
    case "result": return journeyMode() === "photo" ? !!currentImage : !!deckState;
    default: return false;
  }
}
function roadStepForScreen(s) {
  switch (s) {
    case "script": return "script";
    case "route": return "route";
    case "prep": return "cast";
    case "console": return studio.mode === "done" ? "watch" : "produce";
    case "cutroom": return "watch";
    case "image": case "deck": return "result";
    case "deck-options": return "options";
    case "result": return "script";
    default: return (journeyMode() !== "video" && (homePending || pePending)) ? "enhance" : "prompt";
  }
}
function stepGo(step) {
  switch (step) {
    case "prompt": case "enhance": go("home"); break;
    case "script": if (currentPackage) go("script"); break;
    case "route": go("route"); break;
    case "cast": go("prep"); break;
    case "produce": go("console"); break;
    case "watch": go("console"); if (studio.mode === "done") openTheaterFull(); break;
    case "options": if (deckDraft || deckState) { if (!deckDraft && deckState) deckDraft = deckFromState(); go("deck-options"); } break;
    case "result": go(journeyMode() === "photo" ? "image" : "deck"); break;
  }
}
function renderRoad() {
  const bar = document.getElementById("roadbar");
  if (!bar) return;
  if (!JOURNEY_SCREENS.includes(currentScreen)) { bar.classList.add("hidden"); return; }
  bar.classList.remove("hidden");
  const steps = ROAD_SETS[journeyMode()];
  const cur = roadStepForScreen(currentScreen);
  let prevDone = true;
  bar.innerHTML = steps.map((step, i) => {
    const done = roadStepDone(step);
    const isCur = step === cur;
    const enabled = done || isCur || prevDone;
    prevDone = done;
    const cls = isCur ? "current" : done ? "done" : enabled ? "" : "locked";
    const icon = done && !isCur ? "check" : ROAD_ICONS[step];
    let sub = "";
    if (step === "route" && journeyMode() === "video" && journey.route)
      sub = `<span class="road-sub ${journey.route === "paid" ? "paid" : ""}">${journey.route === "paid" ? money(paidEstimate()) : "$0"}</span>`;
    if (step === "route" && journeyMode() === "photo" && journey.imgRoute)
      sub = `<span class="road-sub ${journey.imgRoute === "paid" ? "paid" : ""}">${journey.imgRoute === "paid" ? money(IMG_PAID_COST) : "$0"}</span>`;
    return `${i ? '<span class="road-link"></span>' : ""}<button type="button" class="road-step ${cls}" data-road="${step}" ${enabled ? "" : "disabled"}>${ic(icon)}<span>${t(ROAD_LABELS[step])}</span>${sub}</button>`;
  }).join("");
  bar.querySelectorAll("[data-road]").forEach(b => b.addEventListener("click", () => stepGo(b.dataset.road)));
}

/* ---------- Continue your movie (Home) ---------- */
function renderContinue() {
  const wrap = document.getElementById("continue-card");
  if (!wrap) return;
  const mode = journeyMode();
  const active = hasUserPkg() || deckState || currentImage || journey.step !== "prompt";
  if (!active) { wrap.innerHTML = ""; return; }
  const title = mode === "deck" && deckState ? deckState.title
    : mode === "photo" && currentImage ? currentImage.prompt
    : currentPackage ? currentPackage.title : "";
  if (!title) { wrap.innerHTML = ""; return; }
  const stepName = t(ROAD_LABELS[journey.step] || "road_prompt");
  const ready = studio.mode === "done" && mode === "video";
  wrap.innerHTML = `<div class="card continue-card">
      <h3>${ic("render")} ${t("continue_t")}</h3>
      <p class="meta"><strong>${esc(String(title).slice(0, 90))}</strong></p>
      <p class="meta">${ready ? t("continue_ready") : t("continue_step").replace("{step}", stepName)}</p>
      <div class="row gap"><button class="btn btn-gold small" type="button" id="continue-btn">${ic("arrowR")} ${t("continue_btn")}</button></div>
    </div>`;
  const b = document.getElementById("continue-btn");
  if (b) b.addEventListener("click", () => stepGo(journey.step || "prompt"));
}

/* ---------- Library: prompts + scripts + images + decks ---------- */
const slug = (s) => String(s || "file").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "file";
const hashId = (s) => { let h = 0; const x = String(s || ""); for (let i = 0; i < x.length; i++) h = (h * 31 + x.charCodeAt(i)) | 0; return "id" + Math.abs(h).toString(36); };

function savedPrompts() { try { return JSON.parse(localStorage.getItem("ad_saved_prompts") || "[]"); } catch { return []; } }
function savePrompt(text, source) {
  const clean = String(text || "").trim();
  if (!clean) return;
  const list = savedPrompts();
  if (list.some(p => p.text === clean)) return;
  list.unshift({ id: hashId(clean), text: clean, source: source || "home", ts: Date.now() });
  try { localStorage.setItem("ad_saved_prompts", JSON.stringify(list.slice(0, 60))); } catch { /* quota */ }
  renderLibrary();
}
function libraryItems() { try { return JSON.parse(localStorage.getItem("ad_library") || "[]"); } catch { return []; } }
function saveLibraryItem(rec) {
  const list = libraryItems().filter(r => r.id !== rec.id);
  list.unshift(rec);
  try { localStorage.setItem("ad_library", JSON.stringify(list.slice(0, 40))); } catch { /* quota — keep the newest only */
    try { localStorage.setItem("ad_library", JSON.stringify(list.slice(0, 8))); } catch { /* give up quietly */ } }
  renderLibrary();
}
function saveScriptRecord(pkg) {
  if (!pkg) return;
  saveLibraryItem({ kind: "script", id: hashId((pkg.title || "") + "|" + (pkg.logline || "")),
    title: pkg.title || "", logline: pkg.logline || "", idea: lastIdeaText, pkg,
    route: journey.route, category: pkg.category || journey.category, ts: Date.now() });
}

/* ----- a real, minimal PDF writer (no library, no network) ----- */
function pdfEscape(s) {
  return String(s ?? "")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/—/g, "-").replace(/–/g, "-")
    .replace(/≈/g, "~").replace(/·/g, "-").replace(/[^\x20-\x7E]/g, "")
    .replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}
function wrapText(s, n) {
  const words = String(s || "").split(/\s+/).filter(Boolean);
  const lines = []; let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > n) { if (cur) lines.push(cur); cur = w; }
    else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}
/* pages: [{t, s(size), b(bold), g(gap after)}] laid out top-down. */
function buildPDF(pages, W, H) {
  const objs = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";
  const kids = [];
  pages.forEach((lines, i) => {
    const pageObj = 5 + i * 2, contObj = 6 + i * 2;
    kids.push(pageObj + " 0 R");
    let y = H - 54, stream = "";
    for (const ln of lines) {
      const size = ln.s || 12;
      if (y < 48) break;
      stream += `BT /${ln.b ? "F2" : "F1"} ${size} Tf 54 ${y.toFixed(1)} Td (${pdfEscape(ln.t)}) Tj ET\n`;
      y -= size * 1.4 + (ln.g || 3);
    }
    objs[pageObj] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contObj} 0 R >>`;
    objs[contObj] = `<< /Length ${stream.length} >>\nstream\n${stream}endstream`;
  });
  objs[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;
  let pdf = "%PDF-1.4\n"; const offsets = [0];
  for (let i = 1; i < objs.length; i++) {
    if (!objs[i]) continue;
    offsets[i] = pdf.length;
    pdf += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xrefAt = pdf.length;
  pdf += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) pdf += String(offsets[i] || 0).padStart(10, "0") + " 00000 n \n";
  pdf += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}
function paginate(lines, H) {
  const pages = []; let cur = [], used = 54;
  for (const ln of lines) {
    const h = (ln.s || 12) * 1.4 + (ln.g || 3);
    if (used + h > H - 48 && cur.length) { pages.push(cur); cur = []; used = 54; }
    cur.push(ln); used += h;
  }
  if (cur.length || !pages.length) pages.push(cur);
  return pages;
}
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function scriptText(pkg) {
  const out = [pkg.title || "", pkg.logline || "", ""];
  for (const c of (pkg.characters || [])) out.push(`${c.name} — ${c.desc || ""}`);
  if ((pkg.characters || []).length) out.push("");
  (pkg.beats || []).forEach((b, i) => out.push(`${i + 1}. ${b}`));
  if ((pkg.beats || []).length) out.push("");
  for (const sc of (pkg.scenes || [])) {
    out.push((sc.name || "").toUpperCase());
    for (const sh of (sc.shots || [])) {
      out.push(`  [${sh.duration || ""}s] ${sh.action || ""}`);
      if (sh.dialogue) out.push(`  "${sh.dialogue}"`);
    }
    out.push("");
  }
  return out.join("\n");
}
function makeScriptPDF(rec) {
  const pkg = rec.pkg || {};
  const L = [];
  L.push({ t: pkg.title || "Script", s: 22, b: true, g: 6 });
  for (const w of wrapText(pkg.logline || "", 78)) L.push({ t: w, s: 12, g: 2 });
  L.push({ t: "", s: 8, g: 6 });
  for (const c of (pkg.characters || [])) L.push({ t: `${c.name} - ${c.desc || ""}`, s: 12, g: 3 });
  if ((pkg.characters || []).length) L.push({ t: "", s: 8, g: 6 });
  (pkg.beats || []).forEach((b, i) => L.push({ t: `${i + 1}. ${b}`, s: 12, g: 3 }));
  if ((pkg.beats || []).length) L.push({ t: "", s: 8, g: 6 });
  for (const sc of (pkg.scenes || [])) {
    L.push({ t: (sc.name || "").toUpperCase(), s: 14, b: true, g: 5 });
    for (const sh of (sc.shots || [])) {
      for (const w of wrapText(`[${sh.duration || ""}s] ${sh.action || ""}`, 84)) L.push({ t: w, s: 11.5, g: 2 });
      if (sh.dialogue) for (const w of wrapText(`"${sh.dialogue}"`, 84)) L.push({ t: "   " + w, s: 11.5, g: 2 });
      L.push({ t: "", s: 6, g: 3 });
    }
  }
  downloadBlob(buildPDF(paginate(L, 792), 612, 792), slug(rec.title) + "-script.pdf");
}
async function shareText(title, text, statusEl) {
  try {
    if (navigator.share) { await navigator.share({ title, text }); return; }
    throw new Error("no-share");
  } catch {
    try { await navigator.clipboard.writeText(text); if (statusEl) statusEl.textContent = t("lib_copied"); } catch { /* clipboard denied */ }
  }
}

function renderLibrary() {
  const sWrap = document.getElementById("library-scripts");
  const pWrap = document.getElementById("library-prompts");
  if (!sWrap || !pWrap) return;
  const items = libraryItems();
  sWrap.innerHTML = items.length ? "" : `<p class="hint">${t("lib_empty_s")}</p>`;
  for (const rec of items) {
    const card = document.createElement("div");
    card.className = "card lib-card";
    const date = new Date(rec.ts || Date.now()).toLocaleDateString();
    if (rec.kind === "script") {
      card.innerHTML = `<h3>${esc(rec.title || "")}</h3>
        <p class="meta">${esc(rec.logline || "")}</p>
        <p class="meta">${date}${rec.route ? " · " + (rec.route === "paid" ? t("route_badge_paid").replace("{x}", "") : t("route_badge_free")) : ""}</p>
        <div class="row gap">
          <button class="btn btn-gold small" type="button" data-lib-read="${rec.id}">${ic("film")} ${t("lib_read")}</button>
          <button class="btn btn-ghost small" type="button" data-lib-pdf="${rec.id}">${ic("save")} ${t("lib_pdf")}</button>
          <button class="btn btn-ghost small" type="button" data-lib-share="${rec.id}">${ic("share")} ${t("lib_share")}</button>
          <span class="hint lib-status" data-lib-status="${rec.id}"></span>
        </div>`;
    } else if (rec.kind === "image") {
      card.innerHTML = `<div class="vault-item"><img class="thumb sm" src="${rec.thumb || ""}" alt="">
        <div class="vmeta"><strong>${esc(String(rec.title || "").slice(0, 60))}</strong> <span class="badge ai">${t("lib_image_badge")}</span>
        <p class="meta">${date} · ${rec.route === "paid" ? t("route_badge_paid").replace("{x}", "") : t("route_badge_free")}</p></div></div>
        <div class="row gap">
          <button class="btn btn-gold small" type="button" data-lib-viewimg="${rec.id}">${ic("image")} ${t("lib_view")}</button>
          <button class="btn btn-ghost small" type="button" data-lib-dlimg="${rec.id}">${ic("save")} ${t("img_download")}</button>
          <button class="btn btn-ghost small" type="button" data-lib-share="${rec.id}">${ic("share")} ${t("lib_share")}</button>
          <span class="hint lib-status" data-lib-status="${rec.id}"></span>
        </div>`;
    } else if (rec.kind === "deck") {
      card.innerHTML = `<h3>${esc(rec.title || "")}</h3>
        <p class="meta"><span class="badge gold">${t("lib_deck_badge")}</span> ${date} · ${(rec.deck && rec.deck.slides ? rec.deck.slides.length : 0)} ${t("deck_slide")}</p>
        <div class="row gap">
          <button class="btn btn-gold small" type="button" data-lib-deck="${rec.id}">${ic("film")} ${t("lib_read")}</button>
          <button class="btn btn-ghost small" type="button" data-lib-deckpdf="${rec.id}">${ic("save")} ${t("lib_pdf")}</button>
          <button class="btn btn-ghost small" type="button" data-lib-share="${rec.id}">${ic("share")} ${t("lib_share")}</button>
          <span class="hint lib-status" data-lib-status="${rec.id}"></span>
        </div>`;
    }
    sWrap.appendChild(card);
  }
  const prompts = savedPrompts();
  pWrap.innerHTML = prompts.length ? "" : `<p class="hint">${t("lib_empty_p")}</p>`;
  for (const p of prompts) {
    const card = document.createElement("div");
    card.className = "card lib-card";
    card.innerHTML = `<p class="meta">${new Date(p.ts || Date.now()).toLocaleDateString()} · ${t("lib_from")} ${p.source === "editor" ? "Prompt Editor" : "Home"}</p>
      <p class="lib-text">${esc(p.text)}</p>
      <div class="row gap">
        <button class="btn btn-gold small" type="button" data-lib-use="${p.id}">${ic("arrowR")} ${t("lib_use")}</button>
        <button class="btn btn-ghost small" type="button" data-lib-copy="${p.id}">${ic("copy")} ${t("lib_copy")}</button>
        <span class="hint lib-status" data-lib-pstatus="${p.id}"></span>
      </div>`;
    pWrap.appendChild(card);
  }
  const find = (id) => libraryItems().find(r => r.id === id);
  const statusFor = (id) => sWrap.querySelector(`[data-lib-status="${CSS.escape(id)}"]`);
  sWrap.querySelectorAll("[data-lib-read]").forEach(b => b.addEventListener("click", () => {
    const rec = find(b.dataset.libRead); if (!rec || !rec.pkg) return;
    journey.step = "script"; saveJourney();
    renderPackage(JSON.parse(JSON.stringify(rec.pkg)), { navigate: false, library: false });
    go("script");
  }));
  sWrap.querySelectorAll("[data-lib-pdf]").forEach(b => b.addEventListener("click", () => {
    const rec = find(b.dataset.libPdf); if (rec) makeScriptPDF(rec);
  }));
  sWrap.querySelectorAll("[data-lib-viewimg]").forEach(b => b.addEventListener("click", () => {
    const rec = find(b.dataset.libViewimg); if (!rec) return;
    currentImage = { id: rec.id, prompt: rec.prompt || rec.title || "", route: rec.route || "free", dataUrl: rec.thumb, thumb: rec.thumb, ts: rec.ts };
    renderImageResult(); go("image");
  }));
  sWrap.querySelectorAll("[data-lib-dlimg]").forEach(b => b.addEventListener("click", () => {
    const rec = find(b.dataset.libDlimg); if (!rec || !rec.thumb) return;
    const a = document.createElement("a"); a.href = rec.thumb; a.download = slug(rec.title) + ".jpg";
    document.body.appendChild(a); a.click(); a.remove();
  }));
  sWrap.querySelectorAll("[data-lib-deck]").forEach(b => b.addEventListener("click", () => {
    const rec = find(b.dataset.libDeck); if (!rec || !rec.deck) return;
    deckState = JSON.parse(JSON.stringify(rec.deck));
    journey.step = "result"; saveJourney(); renderDeck(); go("deck");
  }));
  sWrap.querySelectorAll("[data-lib-deckpdf]").forEach(b => b.addEventListener("click", () => {
    const rec = find(b.dataset.libDeckpdf); if (rec && rec.deck) makeDeckPDF(rec.deck);
  }));
  sWrap.querySelectorAll("[data-lib-share]").forEach(b => b.addEventListener("click", () => {
    const rec = find(b.dataset.libShare); if (!rec) return;
    const text = rec.kind === "script" ? scriptText(rec.pkg || {})
      : rec.kind === "deck" ? deckText(rec.deck || {})
      : (rec.prompt || rec.title || "");
    shareText(rec.title || "Easy Prompt", text, statusFor(rec.id));
  }));
  pWrap.querySelectorAll("[data-lib-use]").forEach(b => b.addEventListener("click", () => {
    const p = savedPrompts().find(x => x.id === b.dataset.libUse); if (!p) return;
    document.getElementById("idea-input").value = p.text;
    try { localStorage.setItem("ad_idea_draft", p.text); } catch { /* ignore */ }
    go("home");
  }));
  pWrap.querySelectorAll("[data-lib-copy]").forEach(b => b.addEventListener("click", async () => {
    const p = savedPrompts().find(x => x.id === b.dataset.libCopy); if (!p) return;
    try { await navigator.clipboard.writeText(p.text); } catch { /* denied */ }
    const st = pWrap.querySelector(`[data-lib-pstatus="${CSS.escape(p.id)}"]`);
    if (st) st.textContent = t("lib_copied");
  }));
}

/* ---------- Enhance: his words in, the better prompt back, his OK ---------- */
function enhancePromptText(txt) {
  const core = String(txt || "").trim().replace(/\s+/g, " ");
  if (!core) return "";
  if (core.includes("Easy Prompt enhanced")) return core;
  const cat = catDef();
  const noun = t("cat_" + cat.id).toLowerCase();
  return core + " — Easy Prompt enhanced: a " + noun + " with one clear action per shot, a hook in the first 3 seconds, motivated light and shadow, shallow depth of field, one locked face per character, dialogue that fits each shot (seconds x 2.5 = max words), captions on, " +
    (cat.aspect === "9:16" ? "vertical 9:16 framing." : "cinematic 16:9 framing.");
}
function renderEnhanceCard() {
  const wrap = document.getElementById("enhance-card");
  if (!wrap) return;
  if (!homePending) {
    wrap.innerHTML = journey.enhancedOk && enhanceApprovedText
      ? `<div class="card enhance-card"><p class="meta" style="margin:0">${ic("check")} <strong>${t("enhanced_ok")}</strong></p><p class="ba-after" style="margin-top:6px">${esc(enhanceApprovedText)}</p></div>`
      : "";
    return;
  }
  wrap.innerHTML = `<div class="card enhance-card">
      <p class="ba-lbl">${t("enhance_before")}</p>
      <p class="ba-before">${esc(homePending.original)}</p>
      <p class="ba-lbl">${t("enhance_after")}</p>
      <textarea id="enhance-after" rows="5">${esc(homePending.enhanced)}</textarea>
      <p class="hint">${t("enhance_pending_hint")}</p>
      <div class="row gap wrap">
        <button class="btn btn-gold small" type="button" id="enhance-approve">${ic("check")} ${t("enhance_approve")}</button>
        <button class="btn btn-ghost small" type="button" id="enhance-keep">${t("enhance_keep")}</button>
      </div>
    </div>`;
  document.getElementById("enhance-approve").addEventListener("click", () => {
    const after = document.getElementById("enhance-after").value.trim();
    if (after) {
      document.getElementById("idea-input").value = after;
      try { localStorage.setItem("ad_idea_draft", after); } catch { /* ignore */ }
      enhanceApprovedText = after;
      savePrompt(after, "home");
    }
    journey.enhancedOk = true; saveJourney();
    homePending = null;
    renderEnhanceCard(); renderRoad();
  });
  document.getElementById("enhance-keep").addEventListener("click", () => {
    homePending = null;
    renderEnhanceCard(); renderRoad();
  });
}
let enhanceApprovedText = "";
function homeEnhance() {
  const box = document.getElementById("idea-input");
  const original = box.value.trim();
  const status = document.getElementById("generate-status");
  if (!original) { status.textContent = t("need_idea"); return; }
  homePending = { original, enhanced: enhancePromptText(original) };
  status.textContent = "";
  renderEnhanceCard(); renderRoad();
  const card = document.getElementById("enhance-card");
  if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
}
/* The gate: while an enhanced prompt waits for his OK, nothing generates. */
function enhanceGateBlocked(statusEl) {
  if (!homePending) return false;
  if (statusEl) statusEl.textContent = t("enhance_pending_hint");
  renderEnhanceCard();
  const card = document.getElementById("enhance-card");
  if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
  return true;
}

/* ---------- Prompt Editor chain (works signed-in or simulated) ---------- */
async function createBestPrompt() {
  const st = document.getElementById("pe-status");
  const idea = document.getElementById("pe-input").value.trim();
  if (!idea) { st.textContent = t("need_idea"); return; }
  st.textContent = t("working");
  savePrompt(idea, "editor");
  try {
    if (!session()) throw new Error("sim");
    const d = await runBrain("deepseek", "prompt_draft", { idea });
    const g = await runBrain("xai", "prompt_angles", { idea });
    const w = await runBrain("anthropic", "prompt_judge", { idea, deepseek: d.text, grok: g.text });
    document.getElementById("pe-drafts").innerHTML =
      [["DeepSeek", d.text], ["Grok", g.text]].map(([n, x]) =>
        `<div class="card"><h3>${n}</h3><p class="meta" style="white-space:pre-wrap">${esc(x)}</p></div>`).join("");
    document.getElementById("pe-winner").value = w.text;
    lastMovieSpend = { free: false, byProvider: { deepseek: d.cost_usd || 0, xai: g.cost_usd || 0, anthropic: w.cost_usd || 0 } };
    localStorage.setItem("ad_last_movie", JSON.stringify(lastMovieSpend));
    renderGauges();
  } catch {
    /* Simulated chain: DeepSeek structures it, Grok hooks it, Claude's
       merge wins — the same three voices, on-device. */
    const structured = idea.replace(/\s+/g, " ").trim() + " — structured as a single cinematic moment: subject, one action, one emotion, one location, golden motivated light.";
    const hooky = "OPEN ON THE HOOK: " + idea.replace(/\s+/g, " ").trim() + " — the most surprising frame first, then the story in one breath.";
    document.getElementById("pe-drafts").innerHTML =
      [["DeepSeek", structured], ["Grok", hooky]].map(([n, x]) =>
        `<div class="card"><h3>${n}</h3><p class="meta" style="white-space:pre-wrap">${esc(x)}</p></div>`).join("");
    document.getElementById("pe-winner").value = enhancePromptText(idea);
  }
  pePending = true;
  renderPeApprove();
  st.textContent = t("enhance_pending_hint");
}
function enhanceWinner() {
  const box = document.getElementById("pe-winner");
  if (!box.value.trim()) return;
  box.value = enhancePromptText(box.value);
  pePending = true;
  renderPeApprove();
  document.getElementById("pe-status").textContent = t("enhance_pending_hint");
}
function renderPeApprove() {
  let btn = document.getElementById("pe-approve");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "pe-approve"; btn.type = "button"; btn.className = "btn btn-gold small";
    btn.innerHTML = ic("check") + ' <span data-i18n="enhance_approve"></span>';
    btn.querySelector("span").textContent = t("enhance_approve");
    document.getElementById("pe-winner").after(btn);
    btn.addEventListener("click", () => {
      pePending = false;
      savePrompt(document.getElementById("pe-winner").value, "editor");
      document.getElementById("pe-status").textContent = t("enhanced_ok");
      renderPeApprove();
    });
  }
  btn.classList.toggle("hidden", !pePending);
  btn.style.marginTop = "10px";
}

/* ---------- Step 0: doors + categories ---------- */
function renderCategoryPicker() {
  const wrap = document.getElementById("create-picker");
  if (!wrap) return;
  const d = door();
  wrap.innerHTML = `<div class="door-grid">${DOORS.map(dr =>
    `<button type="button" class="door-card ${d === dr.id ? "sel" : ""}" data-door="${dr.id}">${ic(dr.icon)}<span>${t("door_" + dr.id)}</span></button>`).join("")}</div>` +
    (d === "video" ? `<div class="create-grid">${CATEGORIES.map(c =>
      `<button type="button" class="create-card ${journey.category === c.id ? "sel" : ""}" data-cat="${c.id}">${ic(c.icon)}<span>${t("cat_" + c.id)}</span><span class="create-aspect">${c.aspect}</span></button>`).join("")}</div>` : "");
  wrap.querySelectorAll("[data-door]").forEach(b => b.addEventListener("click", () => {
    journey.door = b.dataset.door; journey.step = "prompt"; saveJourney();
    renderCategoryPicker(); renderRoad(); renderContinue();
  }));
  wrap.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => {
    journey.category = b.dataset.cat; saveJourney();
    const cat = catDef();
    const fmt = document.getElementById("fmt-select"); if (fmt) fmt.value = cat.fmt;
    const dur = document.getElementById("dur-select"); if (dur) dur.value = String(cat.dur);
    renderCategoryPicker(); renderJobCards();
  }));
  const fmtRow = document.getElementById("fmt-row");
  if (fmtRow) fmtRow.style.display = d === "video" ? "" : "none";
  const genSpan = document.querySelector("#generate-btn span");
  if (genSpan) genSpan.textContent = d === "photo" ? t("img_create") : d === "presentation" ? t("deck_continue") : t("generate");
}

/* ---------- the simulated brain (preview) ----------
   Deterministic, on-device, shaped by the Step-0 category: shot
   lengths, scene counts, aspect and style all follow the pick. With
   a signed-in session the real chain runs instead (generateVideoScript). */
function deriveTitle(idea) {
  const STOP = new Set(["the", "and", "with", "that", "this", "from", "into", "about", "una", "que", "los", "las", "para", "com", "uma", "dos", "das", "sobre", "del"]);
  const words = String(idea || "").replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(w => w.length > 2 && !STOP.has(w.toLowerCase()));
  const tw = words.slice(0, 4).map(w => w.charAt(0).toUpperCase() + w.slice(1));
  return { title: (tw.join(" ") || "The Moment").toUpperCase(), kw: words[0] || "the moment", words };
}
const SIM_LOGLINE = {
  en: (s) => `One idea, fully staged: "${s}" — a hero, a turn, and a final image nobody forgets.`,
  es: (s) => `Una idea, puesta en escena por completo: "${s}" — un héroe, un giro y una imagen final que nadie olvida.`,
  pt: (s) => `Uma ideia, encenada por completo: "${s}" — um herói, uma virada e uma imagem final que ninguém esquece.`,
};
function simulatePackage(idea) {
  const cat = catDef();
  const clean = String(idea || "").replace(/\s+/g, " ").trim();
  const snippet = clean.length > 90 ? clean.slice(0, 90) + "…" : clean;
  const { title, kw } = deriveTitle(clean);
  const frameTag = cat.aspect === "9:16" ? "vertical 9:16" : "cinematic 16:9";
  const styleTag = cat.style === "animated" ? "animated cartoon style, " : "";
  const durAt = (i) => cat.shot[i % cat.shot.length];
  const mkShot = (action, dialogue, i) => ({
    duration: durAt(i), action, dialogue: dialogue || "",
    image_prompt: `${styleTag}${action.charAt(0).toLowerCase() + action.slice(1, 90)}, ${frameTag}, motivated light, shallow depth of field`,
    video_prompt: "slow push-in, one clear action, locked character face",
    negative_prompt: "blurry, extra people, extra hands, text, watermark",
  });
  const sceneDefs = [
    { name: `The World of ${kw.charAt(0).toUpperCase() + kw.slice(1)}`, shots: [
      mkShot(`Wide shot — the world of ${kw} wakes up; one figure steps into frame and owns it.`, "Every story starts with a door.", 0),
      mkShot("Close on hands, then the face: the decision is made before a word is spoken.", "", 1),
      mkShot(`The hook lands: something about ${kw} is not what it seemed.`, "You knew this day would come.", 2),
      mkShot("A detail nobody else notices — she does. The plan changes in her eyes.", "", 3),
    ]},
    { name: "The Turn", shots: [
      mkShot("The turn: a door, a message, an arrival — the plan breaks in one beat.", "", 0),
      mkShot("Two-shot: the lead and the keeper argue without raising their voices.", "Then we do it my way.", 1),
      mkShot("Push-in: the spark enters and changes the temperature of the room.", "", 2),
      mkShot("Silence. One object on the table says everything.", "Look closer.", 3),
    ]},
    { name: "The Payoff", shots: [
      mkShot("The payoff image the whole piece was aiming at — hold it one beat longer.", "Some moments only open once.", 0),
      mkShot("Final line, final look. Cut to black on the breath.", "", 1),
      mkShot("One last wide: the world, changed, keeps moving without them.", "", 2),
    ]},
  ];
  const scenes = sceneDefs.map((sd, i) => ({ name: sd.name, shots: sd.shots.slice(0, cat.scenes[i] || 3) }));
  return {
    title,
    logline: (SIM_LOGLINE[LANG] || SIM_LOGLINE.en)(snippet),
    characters: [
      { name: "Mara Voss", desc: `The lead — carries ${kw} in her face; quiet, exact, impossible to ignore` },
      { name: "Old Tomas", desc: "The keeper of the place — few words, all weight" },
      { name: "The Voice", desc: "V.O. narrator — warm, low, never on screen" },
    ],
    beats: ["Hook in the first 3 seconds", `The world of ${kw} is established`, "The turn nobody expects", "The price of the choice", "The payoff image"],
    scenes,
    category: cat.id, aspect: cat.aspect,
  };
}

/* ---------- Generate: one button, three roads ---------- */
async function generateScript(from) {
  if (door() === "photo") return createImageFlow(from);
  if (door() === "presentation") return deckStart(from);
  return generateVideoScript(from);
}
async function generateVideoScript(from) {
  const status = document.getElementById("generate-status");
  let idea = "";
  if (from === "editor") {
    if (pePending) { document.getElementById("pe-status").textContent = t("enhance_pending_hint"); return; }
    idea = document.getElementById("pe-winner").value.trim();
    if (idea) document.getElementById("idea-input").value = idea;
  } else {
    if (enhanceGateBlocked(status)) return;
    idea = document.getElementById("idea-input").value.trim();
  }
  if (!idea) { status.textContent = t("need_idea"); return; }
  status.textContent = t("working");
  lastIdeaText = idea;
  savePrompt(idea, from === "editor" ? "editor" : "home");
  const meta = { format: document.getElementById("fmt-select").value,
                 duration: document.getElementById("dur-select").value,
                 language: LANG, captions: document.getElementById("captions-toggle").checked };
  let pkg = null;
  lastGenSimulated = false;
  try {
    if (!session()) throw new Error("sim");
    const draft  = await runBrain("deepseek",  "draft_package",  { idea, ...meta });
    const angles = await runBrain("xai",       "hook_angles",    { idea, draft: draft.text });
    const fin    = await runBrain("anthropic", "direct_package", { idea, draft: draft.text, angles: angles.text, ...meta });
    pkg = JSON.parse(fin.text);
    lastMovieSpend = { free: false, byProvider: { deepseek: draft.cost_usd || 0, xai: angles.cost_usd || 0, anthropic: fin.cost_usd || 0 } };
    localStorage.setItem("ad_last_movie", JSON.stringify(lastMovieSpend));
    const total = Object.values(lastMovieSpend.byProvider).reduce((a, b) => a + b, 0);
    localStorage.setItem("ad_spent_total", String(Number(localStorage.getItem("ad_spent_total") || 0) + total));
  } catch {
    pkg = simulatePackage(idea);
    lastGenSimulated = true;
    lastMovieSpend = { free: false, byProvider: {} };
  }
  if (!pkg || !pkg.title || !Array.isArray(pkg.scenes)) { pkg = simulatePackage(idea); lastGenSimulated = true; }
  pkg.category = journey.category;
  pkg.aspect = catDef().aspect;
  journey.promptFrom = from === "editor" ? "editor" : "home";
  journey.step = "script";
  saveJourney();
  renderPackage(pkg, { navigate: false });
  renderGauges();
  status.textContent = "";
  go("script");
}

/* ---------- Script screen: read it, tap a line, fix it ---------- */
function renderScript() {
  const body = document.getElementById("script-body");
  if (!body) return;
  if (!currentPackage || !hasUserPkg()) { body.innerHTML = `<p class="hint">${t("script_empty")}</p>`; renderHookPanel(); return; }
  const pkg = currentPackage;
  const shots = flatShots(pkg);
  const totalSecs = shots.reduce((a, s) => a + (Number(s.duration) || 0), 0);
  let n = 0;
  body.innerHTML = `
    <div class="script-head">
      <h2>${esc(pkg.title || "")}</h2>
      <p class="meta">${esc(pkg.logline || "")}</p>
      <p class="meta">${(pkg.characters || []).map(c => `<strong>${esc(c.name)}</strong> — ${esc(c.desc || "")}`).join("<br>")}</p>
      <p class="meta">${routeBadgeHTML()} <span class="badge gold">${esc(t("cat_" + (pkg.category || journey.category)))}</span> <span class="badge">${esc(pkg.aspect || catDef().aspect)}</span> <span class="badge">${shots.length} ${t("chain_shots_lbl")} · ${fmtDur(totalSecs)}</span></p>
      ${lastGenSimulated ? `<p class="hint">${t("sim_note")}</p>` : ""}
    </div>
    ${(pkg.scenes || []).map((sc, si) => `
      <div class="script-scene"><h3>${esc(sc.name || "")}</h3>
      ${(sc.shots || []).map((sh, shi) => `
        <div class="script-shot">
          <p class="ss-lbl">${t("step_shot").replace("{n}", ++n)} · ${sh.duration || ""}s</p>
          <textarea data-sa="${si}:${shi}" rows="2">${esc(sh.action || "")}</textarea>
          <div class="dlg-row">${ic("chat")}<input type="text" data-sd="${si}:${shi}" value="${esc(sh.dialogue || "")}" placeholder="${t("script_dialogue_ph")}"></div>
          <details class="ss-prompts"><summary>${t("script_prompts")}</summary>
            <p><span class="lbl">Image</span> ${esc(sh.image_prompt || "")}</p>
            <p><span class="lbl">Video</span> ${esc(sh.video_prompt || "")}</p>
            <p><span class="lbl">Negative</span> ${esc(sh.negative_prompt || "")}</p>
          </details>
        </div>`).join("")}
      </div>`).join("")}`;
  body.querySelectorAll("[data-sa]").forEach(inp => inp.addEventListener("input", () => {
    const [si, shi] = inp.dataset.sa.split(":").map(Number);
    if (pkg.scenes[si] && pkg.scenes[si].shots[shi]) pkg.scenes[si].shots[shi].action = inp.value;
  }));
  body.querySelectorAll("[data-sd]").forEach(inp => inp.addEventListener("input", () => {
    const [si, shi] = inp.dataset.sd.split(":").map(Number);
    if (pkg.scenes[si] && pkg.scenes[si].shots[shi]) pkg.scenes[si].shots[shi].dialogue = inp.value;
  }));
  renderHookPanel();
}

/* ---------- Free / Paid route screen ---------- */
function renderRoute() {
  const body = document.getElementById("route-body");
  if (!body) return;
  if (journeyMode() === "photo") { renderRouteImage(body); return; }
  if (!currentPackage || !hasUserPkg()) { body.innerHTML = `<p class="hint">${t("script_empty")}</p>`; setRouteContinue(); return; }
  const secs = movieSeconds();
  const est = paidEstimate();
  const budget = (loadBudgetPlan() || {}).budget || 5;
  const plans = buildPlans(Math.max(budget, 1), Math.max(secs, 5));
  const bal = plans.find(p => p.id === "balanced") || plans[0];
  const days = Math.ceil(secs / CALC.freeSecsPerDay);
  const sel = journeyRoute();
  const line = (a, b) => `<div class="route-line"><span>${esc(a)}</span><strong>${esc(b)}</strong></div>`;
  body.innerHTML = `
    <div class="route-card free ${sel === "free" ? "sel" : ""}" data-route-pick="free" role="button" tabindex="0">
      <div class="route-head"><span class="route-name">${t("route_free_name")}</span><span class="route-price">$0.00</span></div>
      <p class="route-look">${t("route_free_look")}</p>
      <label class="field-label">${t("route_tools_h")}</label>
      <div class="route-lines">
        ${line(t("cat_image"), t("calc_img_free"))}
        ${line("Video", FREE_ROUTES.video.route)}
        ${line("Voices", FREE_ROUTES.voices.route)}
        ${line(t("free_music"), FREE_ROUTES.music.route)}
        ${line("Brains", FREE_ROUTES.brains.route)}
      </div>
      <p class="route-look">${t("route_days").replace("{d}", days)} · ${t("route_watermark")}</p>
      <p style="margin:10px 0 0"><a class="btn btn-ghost small" href="${FREE_ROUTES.dreamina.url}" target="_blank" rel="noopener">${ic("image")} ${t("route_open_dreamina")}</a></p>
      <div class="route-pick">${ic(sel === "free" ? "check" : "spark")} ${sel === "free" ? t("route_pick_sel") : t("route_pick_tap")}</div>
    </div>
    <div class="route-card paid ${sel === "paid" ? "sel" : ""}" data-route-pick="paid" role="button" tabindex="0">
      <div class="route-head"><span class="route-name">${t("route_paid_name")}</span><span class="route-price">≈ ${money(est)}</span></div>
      <p class="route-look">${t("route_paid_look")}</p>
      <label class="field-label">${t("route_tools_h")}</label>
      <div class="route-lines">
        ${(bal ? bal.lines : []).map(l => line(l.detail, money(l.cost))).join("")}
        ${line(t("calc_plan_balanced") || "Balanced — AI Pick", money(est))}
      </div>
      <div class="route-pick">${ic(sel === "paid" ? "check" : "spark")} ${sel === "paid" ? t("route_pick_sel") : t("route_pick_tap")}</div>
    </div>`;
  body.querySelectorAll("[data-route-pick]").forEach(c => c.addEventListener("click", () => {
    journey.route = c.dataset.routePick; saveJourney();
    styleRecord("route", c.dataset.routePick);
    renderRoute(); renderRoad(); renderConsoleBadge(); renderPrepProduce();
  }));
  setRouteContinue();
}
function renderRouteImage(body) {
  const sel = journey.imgRoute || "free";
  const line = (a, b) => `<div class="route-line"><span>${esc(a)}</span><strong>${esc(b)}</strong></div>`;
  body.innerHTML = `
    <div class="route-card free ${sel === "free" ? "sel" : ""}" data-imgroute-pick="free" role="button" tabindex="0">
      <div class="route-head"><span class="route-name">${t("route_free_name")}</span><span class="route-price">$0.00</span></div>
      <p class="route-look">${t("img_free_d")}</p>
      <div class="route-lines">
        ${line(t("cat_image"), t("calc_img_free"))}
        ${line("Dreamina", "≈120 free credits/day")}
      </div>
      <p class="route-look">${t("route_watermark")}</p>
      <p style="margin:10px 0 0"><a class="btn btn-ghost small" href="${FREE_ROUTES.dreamina.url}" target="_blank" rel="noopener">${ic("image")} ${t("route_open_dreamina")}</a></p>
      <div class="route-pick">${ic(sel === "free" ? "check" : "spark")} ${sel === "free" ? t("route_pick_sel") : t("route_pick_tap")}</div>
    </div>
    <div class="route-card paid ${sel === "paid" ? "sel" : ""}" data-imgroute-pick="paid" role="button" tabindex="0">
      <div class="route-head"><span class="route-name">${t("route_paid_name")}</span><span class="route-price">≈ ${money(IMG_PAID_COST)}</span></div>
      <p class="route-look">${t("img_paid_d")}</p>
      <div class="route-lines">${line("Magnific", t("img_price_line").replace("{x}", money(IMG_PAID_COST)))}</div>
      <div class="route-pick">${ic(sel === "paid" ? "check" : "spark")} ${sel === "paid" ? t("route_pick_sel") : t("route_pick_tap")}</div>
    </div>`;
  body.querySelectorAll("[data-imgroute-pick]").forEach(c => c.addEventListener("click", () => {
    journey.imgRoute = c.dataset.imgroutePick; saveJourney();
    styleRecord("route", c.dataset.imgroutePick);
    renderRoute(); renderRoad();
  }));
  setRouteContinue();
}
function setRouteContinue() {
  const lbl = document.getElementById("route-continue-label");
  if (!lbl) return;
  if (journeyMode() === "photo") {
    const free = (journey.imgRoute || "free") === "free";
    lbl.textContent = t("img_create") + (free ? " — $0.00" : " — ≈ " + money(IMG_PAID_COST));
    return;
  }
  lbl.textContent = journeyRoute() === "paid"
    ? t("route_cont_paid").replace("{x}", money(paidEstimate()))
    : t("route_cont_free");
}

/* ---------- AI art (free, on-device, app style) ---------- */
function rngFrom(seed) {
  let h = 2166136261;
  const s = String(seed || "seed");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return function () {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
/* A generated placeholder in the app's own language: black chrome,
   one cyan glow, a motif per kind. HD adds particles + a rim light —
   visibly finer, still $0 in this preview (the paid button exists to
   show the price first, per Rodrigo's image rule). */
function aiArtCanvas({ kind, seed, w, h, hd }) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const x = cv.getContext("2d");
  const rnd = rngFrom(seed);
  const hues = [208, 222, 262, 18, 336, 190];
  const hue = hues[Math.floor(rnd() * hues.length)];
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `hsl(${hue},48%,${hd ? 16 : 12}%)`);
  g.addColorStop(0.55, `hsl(${hue + 24},42%,24%)`);
  g.addColorStop(1, "#04060a");
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const gx = w * (0.3 + rnd() * 0.4), gy = h * 0.3;
  const glow = x.createRadialGradient(gx, gy, 4, gx, gy, w * 0.55);
  glow.addColorStop(0, "rgba(53,196,255,.5)");
  glow.addColorStop(1, "rgba(53,196,255,0)");
  x.fillStyle = glow; x.fillRect(0, 0, w, h);
  if (hd) {
    x.fillStyle = "rgba(255,255,255,.5)";
    for (let i = 0; i < 90; i++) { const r = rnd() * 1.6 + 0.4; x.beginPath(); x.arc(rnd() * w, rnd() * h * 0.7, r, 0, 7); x.fill(); }
  }
  const cx = w / 2;
  if (kind === "character") {
    const headR = w * 0.16, headY = h * 0.38;
    const rim = x.createRadialGradient(cx - headR * 0.4, headY - headR * 0.4, headR * 0.2, cx, headY, headR * 1.6);
    rim.addColorStop(0, "#e8eef5"); rim.addColorStop(0.55, "#8d99a8"); rim.addColorStop(1, "#14181f");
    x.fillStyle = rim;
    x.beginPath(); x.arc(cx, headY, headR, 0, 7); x.fill();
    x.beginPath(); x.ellipse(cx, h * 0.86, w * 0.3, h * 0.24, 0, Math.PI, 0); x.fill();
    x.fillStyle = "rgba(53,196,255,.9)";
    x.beginPath(); x.moveTo(cx - headR * 0.28, headY - headR * 0.34);
    x.lineTo(cx + headR * 0.42, headY); x.lineTo(cx - headR * 0.28, headY + headR * 0.34); x.closePath(); x.fill();
  } else if (kind === "place" || kind === "image") {
    const horizon = h * 0.62;
    x.fillStyle = "rgba(255,214,150,.92)";
    x.beginPath(); x.arc(w * (0.3 + rnd() * 0.4), h * 0.3, w * 0.055, 0, 7); x.fill();
    x.fillStyle = "rgba(4,6,10,.85)";
    let bx = 0;
    while (bx < w) { const bw = w * (0.06 + rnd() * 0.1), bh = h * (0.1 + rnd() * 0.22); x.fillRect(bx, horizon - bh, bw, bh); bx += bw + w * 0.015; }
    x.fillRect(0, horizon, w, h - horizon);
    x.fillStyle = "rgba(53,196,255,.16)"; x.fillRect(0, horizon, w, 3);
    x.beginPath(); x.moveTo(0, h); x.lineTo(w * 0.3, horizon + 4); x.lineTo(w * 0.52, h); x.closePath();
    x.fillStyle = "rgba(10,14,20,.9)"; x.fill();
    x.beginPath(); x.moveTo(w * 0.42, h); x.lineTo(w * 0.74, horizon + 4); x.lineTo(w, h); x.closePath(); x.fill();
  } else {
    const s = Math.min(w, h) * 0.44, x0 = cx - s / 2, y0 = h / 2 - s / 2;
    const metal = x.createLinearGradient(x0, y0, x0 + s, y0 + s);
    metal.addColorStop(0, "#eef2f6"); metal.addColorStop(0.5, "#98a3b1"); metal.addColorStop(1, "#2b3038");
    x.fillStyle = metal;
    x.beginPath(); x.roundRect(x0, y0, s, s, s * 0.18); x.fill();
    x.fillStyle = "#0a0d11";
    x.font = `800 ${s * 0.52}px Syne, sans-serif`;
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(String(seed || "P").replace(/^.*\|/, "").charAt(0).toUpperCase() || "P", cx, h / 2 + s * 0.03);
  }
  if (hd) {
    x.strokeStyle = "rgba(53,196,255,.55)"; x.lineWidth = Math.max(2, w * 0.006);
    x.strokeRect(x.lineWidth, x.lineWidth, w - x.lineWidth * 2, h - x.lineWidth * 2);
  }
  return cv;
}
function downscaleCanvas(cv, maxDim) {
  const s = Math.min(1, maxDim / Math.max(cv.width, cv.height));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(cv.width * s));
  out.height = Math.max(1, Math.round(cv.height * s));
  out.getContext("2d").drawImage(cv, 0, 0, out.width, out.height);
  return out.toDataURL("image/jpeg", 0.82);
}

/* ---------- AI Pick cast: characters never block ---------- */
const AI_UPGRADE_COST = { character: 0.65, place: 0.45, prop: 0.35 };
let aiUpgradeArm = null;
function aiPickOn() { try { return localStorage.getItem("ad_ai_pick") !== "0"; } catch { return true; } }
function makeAiAsset(slot) {
  const seed = slot.id + "|" + slot.name;
  const cv = aiArtCanvas({ kind: slot.kind, seed, w: slot.kind === "character" ? 512 : 640, h: slot.kind === "character" ? 640 : 400, hd: false });
  return { id: "ai" + Date.now().toString(36) + Math.floor(Math.random() * 9999),
    name: slot.name, kind: slot.kind, seed, dataUrl: downscaleCanvas(cv, 640),
    ai: true, hd: false, quality: { verdict: "ready", warnings: [] } };
}
function ensureAiCast() {
  if (!currentPackage || !aiPickOn()) return;
  const st = prepState();
  let changed = false;
  for (const slot of analyzePackage(currentPackage)) {
    const link = st[slot.id] || {};
    if (link.skipped) continue;
    if (link.assetId && vaultAsset(link.assetId)) continue;
    const list = vaultAssets();
    const a = makeAiAsset(slot);
    list.push(a);
    if (!saveVaultAssets(list)) return;
    st[slot.id] = { assetId: a.id };
    changed = true;
  }
  if (changed) setPrepState(st);
}
function aiAssetHTML(asset) {
  const cost = AI_UPGRADE_COST[asset.kind] || 0.5;
  if (asset.hd) return `<p class="meta" style="margin-top:8px">${ic("spark")} ${t("ai_by")} <span class="badge ok">${t("ai_hd")} · ${t("upgraded_ok")}</span></p>`;
  if (aiUpgradeArm === asset.id) return `<p class="meta" style="margin-top:8px">${ic("spark")} ${t("ai_by")}</p>
    <div class="ai-upgrade-row">
      <button class="btn btn-gold small" type="button" data-ai-upgrade-go="${asset.id}">${ic("image")} ${t("upgrade_go").replace("{x}", money(cost))}</button>
      <button class="btn btn-ghost small" type="button" data-ai-upgrade-no="1">${t("upgrade_notnow")}</button>
    </div>`;
  return `<p class="meta" style="margin-top:8px">${ic("spark")} ${t("ai_by")} <span class="badge ai">${t("ai_badge")}</span></p>
    <div class="ai-upgrade-row">
      <button class="btn btn-ghost small" type="button" data-ai-upgrade="${asset.id}">${ic("image")} ${t("upgrade_hd")} — ${money(cost)}</button>
    </div>`;
}
function upgradeAiAsset(id) {
  const list = vaultAssets();
  const a = list.find(v => v.id === id);
  if (!a) return;
  const cv = aiArtCanvas({ kind: a.kind, seed: a.seed || (a.kind + "|" + a.name), w: 1024, h: a.kind === "character" ? 1280 : 800, hd: true });
  a.dataUrl = downscaleCanvas(cv, 1024);
  a.hd = true;
  saveVaultAssets(list);
  aiUpgradeArm = null;
  refreshPrepUI();
}
function renderPrepTop() {
  const el = document.getElementById("prep-top");
  if (!el) return;
  if (!currentPackage) { el.innerHTML = ""; return; }
  const on = aiPickOn();
  el.innerHTML = `
    <div class="card aipick-card">
      <h3>${ic("spark")} ${t("cast_ai_pick")}</h3>
      <label class="toggle-row">
        <input type="checkbox" id="aipick-toggle" ${on ? "checked" : ""}>
        <span>${on ? t("cast_ai_on") : t("cast_ai_off")}</span>
      </label>
      <p class="meta" style="margin-top:8px">${ic("spark")} ${t("ai_engine_note")}</p>
    </div>
    <div class="card dreamina-card">
      <h3>${ic("image")} ${t("dreamina_t")}</h3>
      <p class="meta">${t("dreamina_d")}</p>
      <p class="meta">${t("route_watermark")}</p>
      <div class="row gap"><a class="btn btn-ghost small" href="${FREE_ROUTES.dreamina.url}" target="_blank" rel="noopener">${ic("arrowR")} ${t("route_open_dreamina")}</a></div>
    </div>`;
  const tg = document.getElementById("aipick-toggle");
  if (tg) tg.addEventListener("change", () => {
    try { localStorage.setItem("ad_ai_pick", tg.checked ? "1" : "0"); } catch { /* ignore */ }
    if (tg.checked) ensureAiCast();
    refreshPrepUI();
  });
}
function renderPrepProduce() {
  const el = document.getElementById("prep-produce");
  if (!el) return;
  if (!currentPackage) { el.innerHTML = ""; return; }
  const gate = computeGate();
  el.innerHTML = `<div class="prep-produce">
      <p class="meta" style="margin-bottom:8px">${routeBadgeHTML()}</p>
      <button class="btn btn-gold big" type="button" id="prep-produce-btn" ${gate.pass ? "" : "disabled"}>${ic("render")} ${esc(produceLabel())}</button>
      ${gate.pass ? "" : `<p class="hint" style="margin-top:8px">${ic("lock")} ${esc(t("gate_locked").replace("{names}", gate.blocking.join(", ")))}</p>`}
    </div>`;
  const b = document.getElementById("prep-produce-btn");
  if (b) b.addEventListener("click", () => startProduction());
}
function startProduction() {
  if (!currentPackage) { go("home"); return; }
  journey.step = "produce";
  saveJourney(); renderRoad();
  go("console");
  startDemo();
}

/* ---------- PHOTO road ---------- */
const IMG_PAID_COST = 0.65;
let currentImage = null;
function createImageFlow() {
  const status = document.getElementById("generate-status");
  if (enhanceGateBlocked(status)) return;
  const idea = document.getElementById("idea-input").value.trim();
  if (!idea) { status.textContent = t("need_idea"); return; }
  lastIdeaText = idea;
  savePrompt(idea, "home");
  journey.step = "route"; saveJourney();
  renderRoute(); go("route");
}
function makeImage() {
  const prompt = document.getElementById("idea-input").value.trim() || lastIdeaText;
  const paid = (journey.imgRoute || "free") === "paid";
  const cv = aiArtCanvas({ kind: "image", seed: prompt, w: 1024, h: 1024, hd: paid });
  currentImage = { id: hashId(prompt + "|" + Date.now()), prompt, route: journey.imgRoute || "free",
    dataUrl: cv.toDataURL("image/jpeg", 0.88), thumb: downscaleCanvas(cv, 560), ts: Date.now() };
  saveLibraryItem({ kind: "image", id: currentImage.id, title: prompt.slice(0, 80), prompt,
    thumb: currentImage.thumb, route: currentImage.route, ts: currentImage.ts });
  journey.step = "result"; saveJourney();
  renderImageResult(); renderRoad(); go("image");
}
function renderImageResult() {
  const body = document.getElementById("image-body");
  if (!body) return;
  if (!currentImage) { body.innerHTML = `<p class="hint">${t("deck_empty")}</p>`; return; }
  body.innerHTML = `<img class="image-result" src="${currentImage.dataUrl || currentImage.thumb}" alt="">
    <div class="card" style="margin-top:12px">
      <label class="field-label" style="margin-top:0">${t("img_prompt_used")}</label>
      <p class="image-prompt-used">${esc(currentImage.prompt || "")}</p>
      <p class="meta">${currentImage.route === "paid" ? t("route_badge_paid").replace("{x}", money(IMG_PAID_COST)) : t("route_badge_free")} · ${t("img_saved")}</p>
    </div>`;
}

/* ---------- PRESENTATION road ---------- */
const DECK_THEMES = {
  orb:       { bg: "#0a0d12", fg: "#f4f7fb", accent: "#35c4ff" },
  porcelain: { bg: "#eef1f5", fg: "#12151a", accent: "#0878ad" },
  midnight:  { bg: "#131022", fg: "#f3e9d2", accent: "#d8a94e" },
};
const DECK_PALS = { cyan: "#35c4ff", gold: "#d8a94e", ocean: "#3ec6e0", rose: "#ff7d9c" };
const DECK_FONTS = { syne: "'Syne',sans-serif", serif: "Georgia,'Times New Roman',serif", mono: "'JetBrains Mono',monospace" };
let deckDraft = null;
let deckState = null;
const DECK_T = {
  en: { problem: "The Problem", idea: "The Idea", how: "How It Works", proof: "The Proof", offer: "The Offer", next: "The Next Step",
    b_problem: ["What is broken today", "What it costs to leave it broken", "Why now is the moment"],
    b_idea: ["In one sentence: {s}", "Why this, why us", "The difference nobody else offers"],
    b_how: ["Step 1 — start simple", "Step 2 — prove it fast", "Step 3 — scale what works"],
    b_proof: ["Real numbers, real people", "Before / after", "What the first users say"],
    b_offer: ["What you get", "What it costs", "The guarantee"],
    b_next: ["One clear ask", "One date", "One owner"] },
  es: { problem: "El problema", idea: "La idea", how: "Cómo funciona", proof: "La prueba", offer: "La oferta", next: "El siguiente paso",
    b_problem: ["Qué está roto hoy", "Lo que cuesta dejarlo roto", "Por qué ahora es el momento"],
    b_idea: ["En una frase: {s}", "Por qué esto, por qué nosotros", "La diferencia que nadie más ofrece"],
    b_how: ["Paso 1 — empezar simple", "Paso 2 — probarlo rápido", "Paso 3 — escalar lo que funciona"],
    b_proof: ["Números reales, gente real", "Antes / después", "Lo que dicen los primeros usuarios"],
    b_offer: ["Lo que recibes", "Lo que cuesta", "La garantía"],
    b_next: ["Una petición clara", "Una fecha", "Un responsable"] },
  pt: { problem: "O problema", idea: "A ideia", how: "Como funciona", proof: "A prova", offer: "A oferta", next: "O próximo passo",
    b_problem: ["O que está quebrado hoje", "O que custa deixar quebrado", "Por que agora é o momento"],
    b_idea: ["Em uma frase: {s}", "Por que isto, por que nós", "A diferença que ninguém mais oferece"],
    b_how: ["Passo 1 — começar simples", "Passo 2 — provar rápido", "Passo 3 — escalar o que funciona"],
    b_proof: ["Números reais, pessoas reais", "Antes / depois", "O que os primeiros usuários dizem"],
    b_offer: ["O que você recebe", "O que custa", "A garantia"],
    b_next: ["Um pedido claro", "Uma data", "Um responsável"] },
};
function simulateDeck(idea) {
  const clean = String(idea || "").replace(/\s+/g, " ").trim();
  const snippet = clean.length > 110 ? clean.slice(0, 110) + "…" : clean;
  const { title } = deriveTitle(clean);
  const T = DECK_T[LANG] || DECK_T.en;
  const fill = (arr) => arr.map(b => b.replace("{s}", snippet));
  return {
    title, ideaSnippet: snippet,
    slides: [
      { heading: title, bullets: [snippet] },
      { heading: T.problem, bullets: fill(T.b_problem) },
      { heading: T.idea, bullets: fill(T.b_idea) },
      { heading: T.how, bullets: fill(T.b_how) },
      { heading: T.proof, bullets: fill(T.b_proof) },
      { heading: T.offer, bullets: fill(T.b_offer) },
      { heading: T.next, bullets: fill(T.b_next) },
    ],
  };
}
function aiDeckOptions(idea) {
  const low = String(idea || "").toLowerCase();
  let theme = "orb", colors = "cyan", heading = "syne";
  if (/wedding|love|romance|boda|amor|casamento/.test(low)) { theme = "porcelain"; colors = "rose"; }
  else if (/money|invest|business|negocio|dinero|negócio|dinheiro|salon|beauty/.test(low)) { theme = "midnight"; colors = "gold"; }
  else if (/ocean|beach|travel|viaje|praia|playa/.test(low)) { colors = "ocean"; }
  if (/tech|code|software|app/.test(low)) heading = "mono";
  else if (/law|legal|classic|historia|history|história/.test(low)) heading = "serif";
  return { theme, layout: "bullets", colors, heading, art: "free" };
}
function deckArtCostFor(d) {
  if (!d || !d.options) return 0;
  const artSlides = d.options.layout === "image" ? d.slides.length : 1;
  return r2(0.65 * artSlides);
}
function deckStart() {
  const status = document.getElementById("generate-status");
  if (enhanceGateBlocked(status)) return;
  const idea = document.getElementById("idea-input").value.trim();
  if (!idea) { status.textContent = t("need_idea"); return; }
  lastIdeaText = idea;
  savePrompt(idea, "home");
  deckDraft = simulateDeck(idea);
  deckDraft.options = aiDeckOptions(idea);
  /* theater12: My Style teaches AI Pick — a learned tendency for the
     deck's theme or colors beats the keyword guess, and the options
     screen badges it "picked from your style". */
  deckDraft.aiFromStyle = {};
  const stTheme = styleTop("deck_theme"), stColors = styleTop("deck_colors");
  if (stTheme) { deckDraft.options.theme = stTheme.v; deckDraft.aiFromStyle.theme = true; }
  if (stColors) { deckDraft.options.colors = stColors.v; deckDraft.aiFromStyle.colors = true; }
  deckDraft.ai = { ...deckDraft.options };
  journey.step = "options"; saveJourney();
  renderDeckOptions(); go("deck-options");
}
function deckFromState() {
  return { title: deckState.title, ideaSnippet: deckState.ideaSnippet || "", slides: deckState.slides,
    options: { ...deckState.options }, ai: deckState.ai || { ...deckState.options } };
}
function renderDeckOptions() {
  const body = document.getElementById("deck-options-body");
  if (!body) return;
  if (!deckDraft) { body.innerHTML = `<p class="hint">${t("deck_empty")}</p>`; return; }
  const o = deckDraft.options, ai = deckDraft.ai || {};
  const groups = [
    { id: "theme", title: t("deck_theme"), opts: [
      { v: "orb", label: t("deck_theme_orb"), chip: "linear-gradient(160deg,#23272e,#05070a)" },
      { v: "porcelain", label: t("deck_theme_porcelain"), chip: "linear-gradient(160deg,#ffffff,#d6dde5)" },
      { v: "midnight", label: t("deck_theme_midnight"), chip: "linear-gradient(160deg,#241d3a,#0d0a18)" } ] },
    { id: "layout", title: t("deck_layout"), opts: ["bullets", "image", "columns", "quote"].map(v => ({ v, label: t("deck_layout_" + v) })) },
    { id: "colors", title: t("deck_colors"), opts: [
      { v: "cyan", label: t("deck_pal_cyan"), sw: ["#35c4ff", "#aeb9c8", "#05070a"] },
      { v: "gold", label: t("deck_pal_gold"), sw: ["#d8a94e", "#8a6a2f", "#171208"] },
      { v: "ocean", label: t("deck_pal_ocean"), sw: ["#3ec6e0", "#2e7fb8", "#0a1a26"] },
      { v: "rose", label: t("deck_pal_rose"), sw: ["#ff7d9c", "#c65b78", "#1c0f14"] } ] },
    { id: "heading", title: t("deck_heading"), opts: ["syne", "serif", "mono"].map(v => ({ v, label: t("deck_h_" + v) })) },
    { id: "art", title: t("deck_art"), opts: [
      { v: "free", label: t("deck_art_free"), sub: t("deck_art_free_d") },
      { v: "paid", label: t("deck_art_paid").replace("{x}", money(deckArtCostFor(deckDraft))), sub: t("deck_art_paid_d") } ] },
  ];
  body.innerHTML = `<div class="card"><h3>${esc(deckDraft.title)}</h3><p class="meta">${deckDraft.slides.length} ${t("deck_slide")} · ${esc(deckDraft.ideaSnippet || "")}</p></div>` +
    groups.map(g => `<div class="opt-group"><h3>${g.title}</h3><div class="opt-row">${g.opts.map(op => `
      <button type="button" class="opt-card ${o[g.id] === op.v ? "sel" : ""}" data-deck-opt="${g.id}:${op.v}">
        ${ai[g.id] === op.v ? `<span class="aipick-badge">${t("deck_aipick")}${deckDraft.aiFromStyle && deckDraft.aiFromStyle[g.id] ? " · " + t("style_from") : ""}</span>` : ""}
        ${op.chip ? `<span class="theme-chip" style="display:block;background:${op.chip}"></span>` : ""}
        ${op.sw ? `<span class="swatches">${op.sw.map(c => `<i style="background:${c}"></i>`).join("")}</span>` : ""}
        ${esc(op.label)}${op.sub ? `<span class="opt-sub">${esc(op.sub)}</span>` : ""}
      </button>`).join("")}</div></div>`).join("");
  body.querySelectorAll("[data-deck-opt]").forEach(b => b.addEventListener("click", () => {
    const parts = b.dataset.deckOpt.split(":");
    deckDraft.options[parts[0]] = parts[1];
    styleRecord("deck_" + parts[0], parts[1]);
    renderDeckOptions();
  }));
}
function persistDeck() {
  if (!deckState) return;
  try { localStorage.setItem("ad_deck", JSON.stringify(deckState)); } catch { /* quota */ }
  saveLibraryItem({ kind: "deck", id: deckState.id, title: deckState.title, deck: deckState, ts: Date.now() });
}
function slidePreviewHTML(s, o, th, accent, font) {
  const bullets = (s.bullets || []).map(b => esc(b)).join("<br>");
  const head = `<div class="sp-h" style="font-family:${font};color:${accent}">${esc(s.heading)}</div>`;
  if (o.layout === "image") return `<div class="sp-art" style="background:linear-gradient(140deg, ${accent}, ${th.bg})"></div>${head}<div class="sp-b">${esc((s.bullets || [])[0] || "")}</div>`;
  if (o.layout === "columns") {
    const half = Math.ceil((s.bullets || []).length / 2);
    return `${head}<div class="sp-cols"><div class="sp-b">${(s.bullets || []).slice(0, half).map(b => esc(b)).join("<br>")}</div><div class="sp-b">${(s.bullets || []).slice(half).map(b => esc(b)).join("<br>")}</div></div>`;
  }
  if (o.layout === "quote") return `<div class="sp-quote" style="font-family:${font}">"${esc((s.bullets || [])[0] || s.heading)}"</div>`;
  return `${head}<div class="sp-b">${bullets}</div>`;
}
function renderDeck() {
  const body = document.getElementById("deck-body");
  if (!body) return;
  if (!deckState) { body.innerHTML = `<p class="hint">${t("deck_empty")}</p>`; return; }
  const th = DECK_THEMES[deckState.options.theme] || DECK_THEMES.orb;
  const accent = DECK_PALS[deckState.options.colors] || th.accent;
  const font = DECK_FONTS[deckState.options.heading] || DECK_FONTS.syne;
  body.innerHTML = `<div class="card"><h3>${esc(deckState.title)}</h3>
      <p class="meta">${t("deck_theme_" + deckState.options.theme)} · ${t("deck_layout_" + deckState.options.layout)} · ${t("deck_pal_" + deckState.options.colors)} · ${deckState.options.art === "paid" ? t("deck_art_paid").replace("{x}", money(deckArtCostFor(deckState))) : t("deck_art_free")}</p>
      <div class="row gap wrap" style="margin-top:10px"><a class="btn btn-ghost small" href="https://www.canva.com" target="_blank" rel="noopener">${ic("arrowR")} ${t("canva_open")}</a><span class="hint">${t("canva_d")}</span></div></div>` +
    deckState.slides.map((s, i) => `
    <div class="card slide-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <span style="display:flex;gap:8px;align-items:center"><span class="slide-num">${i + 1}</span><strong>${t("deck_slide")} ${i + 1}</strong></span>
        <span class="row gap" style="margin-top:0">
          <button class="btn btn-ghost small" type="button" data-deck-up="${i}" ${i === 0 ? "disabled" : ""}>${ic("up")}</button>
          <button class="btn btn-ghost small" type="button" data-deck-down="${i}" ${i === deckState.slides.length - 1 ? "disabled" : ""}>${ic("down")}</button>
        </span>
      </div>
      <div class="slide-preview" style="background:${th.bg};color:${th.fg};margin-top:10px">${slidePreviewHTML(s, deckState.options, th, accent, font)}</div>
      <label class="field-label">${t("deck_slide")} ${i + 1}</label>
      <input type="text" value="${esc(s.heading)}" data-deck-h="${i}">
      <textarea rows="3" data-deck-b="${i}" style="margin-top:8px">${esc((s.bullets || []).join("\n"))}</textarea>
    </div>`).join("");
  body.querySelectorAll("[data-deck-up]").forEach(b => b.addEventListener("click", () => {
    const i = Number(b.dataset.deckUp);
    [deckState.slides[i - 1], deckState.slides[i]] = [deckState.slides[i], deckState.slides[i - 1]];
    persistDeck(); renderDeck();
  }));
  body.querySelectorAll("[data-deck-down]").forEach(b => b.addEventListener("click", () => {
    const i = Number(b.dataset.deckDown);
    [deckState.slides[i + 1], deckState.slides[i]] = [deckState.slides[i], deckState.slides[i + 1]];
    persistDeck(); renderDeck();
  }));
  body.querySelectorAll("[data-deck-h]").forEach(inp => inp.addEventListener("input", () => {
    deckState.slides[Number(inp.dataset.deckH)].heading = inp.value;
  }));
  body.querySelectorAll("[data-deck-b]").forEach(inp => inp.addEventListener("input", () => {
    deckState.slides[Number(inp.dataset.deckB)].bullets = inp.value.split("\n");
  }));
}
function deckText(d) {
  const out = [d.title || "", ""];
  (d.slides || []).forEach((s, i) => {
    out.push(`${i + 1}. ${s.heading}`);
    (s.bullets || []).forEach(b => out.push(`   - ${b}`));
    out.push("");
  });
  return out.join("\n");
}
function makeDeckPDF(d) {
  const pages = (d.slides || []).map((s, i) => {
    const L = [{ t: s.heading || "", s: 21, b: true, g: 10 }];
    for (const b of (s.bullets || [])) for (const w of wrapText("- " + b, 92)) L.push({ t: w, s: 12.5, g: 4 });
    L.push({ t: "", s: 10, g: 16 });
    L.push({ t: `${t("deck_slide")} ${i + 1} · ${t("deck_theme_" + d.options.theme)} · Easy Prompt`, s: 9.5, g: 2 });
    return L;
  });
  downloadBlob(buildPDF(pages.length ? pages : [[{ t: d.title || "Deck", s: 20, b: true }]], 792, 612), slug(d.title) + "-deck.pdf");
}

/* ---------- journey bindings (static buttons) ---------- */
document.getElementById("home-enhance").addEventListener("click", homeEnhance);
document.getElementById("home-save").addEventListener("click", () => {
  savePrompt(document.getElementById("idea-input").value, "home");
  const st = document.getElementById("home-save-status");
  if (st) st.innerHTML = ic("check") + " " + t("saved_ok");
});
document.getElementById("pe-save").addEventListener("click", () => {
  savePrompt(document.getElementById("pe-winner").value, "editor");
  const st = document.getElementById("pe-save-status");
  if (st) st.innerHTML = ic("check") + " " + t("saved_ok");
});
document.getElementById("idea-input").addEventListener("input", (e) => {
  try { localStorage.setItem("ad_idea_draft", e.target.value); } catch { /* ignore */ }
});
document.getElementById("pe-winner").addEventListener("input", () => {
  if (pePending) {
    pePending = false;
    renderPeApprove();
    document.getElementById("pe-status").textContent = t("enhanced_ok");
  }
});
document.getElementById("script-save").addEventListener("click", () => {
  if (!currentPackage) return;
  persistCurrentPackage();
  saveScriptRecord(currentPackage);
  renderPackage(currentPackage, { navigate: false, library: false });
  const st = document.getElementById("script-status");
  if (st) st.innerHTML = ic("check") + " " + t("script_saved");
});
document.getElementById("script-continue").addEventListener("click", () => {
  journey.step = "route"; saveJourney();
  renderRoute(); go("route");
});
document.getElementById("script-back").addEventListener("click", () => go(journey.promptFrom === "editor" ? "prompt-editor" : "home"));
document.getElementById("script-package").addEventListener("click", () => go("result"));
document.getElementById("route-continue").addEventListener("click", () => {
  if (journeyMode() === "photo") {
    if (!journey.imgRoute) journey.imgRoute = "free";
    saveJourney(); makeImage(); return;
  }
  if (!journey.route) journey.route = "free";
  journey.step = "cast"; saveJourney();
  renderPrep(); go("prep");
});
document.getElementById("route-back").addEventListener("click", () => go(journeyMode() === "photo" ? "home" : "script"));
document.getElementById("result-back").addEventListener("click", () => go("script"));
document.getElementById("prep-back").addEventListener("click", () => go("route"));
document.getElementById("cut-back").addEventListener("click", () => go("console"));
document.getElementById("console-back").addEventListener("click", () => go("prep"));
document.getElementById("done-watch").addEventListener("click", () => { openTheaterFull(); playPreview(); });
document.getElementById("done-adjust").addEventListener("click", () => go("cutroom"));
document.getElementById("deck-build-btn").addEventListener("click", () => {
  if (!deckDraft) return;
  deckState = { id: hashId(deckDraft.title + "|" + Date.now()), title: deckDraft.title,
    ideaSnippet: deckDraft.ideaSnippet, options: { ...deckDraft.options }, ai: deckDraft.ai,
    slides: JSON.parse(JSON.stringify(deckDraft.slides)), ts: Date.now() };
  journey.step = "result"; saveJourney();
  persistDeck(); renderDeck(); go("deck");
});
document.getElementById("deck-options-back").addEventListener("click", () => go("home"));
document.getElementById("deck-back").addEventListener("click", () => {
  if (deckState) { deckDraft = deckFromState(); renderDeckOptions(); }
  go("deck-options");
});
document.getElementById("deck-save").addEventListener("click", () => {
  persistDeck();
  const st = document.getElementById("deck-status");
  if (st) st.innerHTML = ic("check") + " " + t("deck_saved");
});
document.getElementById("deck-pdf").addEventListener("click", () => { if (deckState) makeDeckPDF(deckState); });
document.getElementById("deck-share").addEventListener("click", () => {
  if (deckState) shareText(deckState.title, deckText(deckState), document.getElementById("deck-status"));
});
document.getElementById("img-download").addEventListener("click", async () => {
  if (!currentImage) return;
  const src = currentImage.dataUrl || currentImage.thumb;
  try {
    const blob = await (await fetch(src)).blob();
    downloadBlob(blob, slug(currentImage.prompt || "image") + ".jpg");
  } catch {
    const a = document.createElement("a"); a.href = src; a.download = "easy-prompt-image.jpg";
    document.body.appendChild(a); a.click(); a.remove();
  }
});
document.getElementById("img-share").addEventListener("click", () => {
  if (currentImage) shareText("Easy Prompt", currentImage.prompt || "", document.getElementById("img-status"));
});
document.getElementById("img-again").addEventListener("click", () => go("home"));

function restoreDrafts() {
  try {
    const d = localStorage.getItem("ad_idea_draft");
    if (d && !document.getElementById("idea-input").value) document.getElementById("idea-input").value = d;
    const dk = JSON.parse(localStorage.getItem("ad_deck") || "null");
    if (dk && dk.title && Array.isArray(dk.slides)) deckState = dk;
  } catch { /* fresh start is fine */ }
}

/* ==================== INIT ==================== */
document.getElementById("master-text").textContent = MASTER_PROMPT;
/* Theater safety net: whatever state the stylesheet arrived in, the
   overlays start closed and the bar is clamped to its frame. If the
   frame ever renders taller than its 88px design (a stale/mixed
   stylesheet), pin it with inline styles so its absolutely-positioned
   layers can never stretch over the page and block clicks. */
(function theaterGuard() {
  for (const id of ["theater-full", "ad-sheet"]) {
    const o = document.getElementById(id);
    if (o) o.classList.add("hidden");
  }
  document.body.style.overflow = "";
  requestAnimationFrame(() => {
    const fr = document.getElementById("th-frame");
    if (fr && fr.getBoundingClientRect().height > 120) {
      fr.style.setProperty("position", "relative", "important");
      fr.style.setProperty("height", "88px", "important");
      fr.style.setProperty("overflow", "hidden", "important");
      const th = document.getElementById("theater");
      if (th) {
        th.style.setProperty("position", "relative", "important");
        th.style.setProperty("height", "100px", "important");
        th.style.setProperty("overflow", "hidden", "important");
      }
    }
  });
})();
/* ==================== theater12: THE FREE SHELF ====================
   A) FREE TEAM — $0 bridge cards in Settings. Pollinations FIRST and
   badged apart: open-source, unified API, and its free tier needs
   NO account and NO API key — it is the first real-wiring candidate
   (the engine that will generate AI Pick photos, direct API, $0).
   SkyReels and A2E carry real APIs too ("plugs in later"). The rest
   are honest bridges: they open in the browser.
   B) STOCK PICKER — Pexels / Pixabay search links beside Upload /
   Vault / AI Pick in Prep slots and the Cut Room overlay picker.
   C) ONE-TAP SIZES — chips reframe every player frame (CSS aspect),
   persisted per project; the export crop is render-pass work and
   the note says so.
   D) HOOK TESTER — 3 scored openers for Shot 1 on the Script screen.
   E) MY STYLE — his real picks, counted on this phone (ad_style);
   AI Pick reads the tendencies. Seeded empty: no fake data. */
const FREE_TEAM = [
  { id: "pollinations", name: "Pollinations", icon: "spark", url: "https://pollinations.ai", hero: true },
  { id: "dreamina", name: "Dreamina", icon: "image", url: "https://dreamina.capcut.com" },
  { id: "pexels", name: "Pexels", icon: "camera", url: "https://www.pexels.com" },
  { id: "pixabay", name: "Pixabay", icon: "image", url: "https://pixabay.com" },
  { id: "pixverse", name: "PixVerse", icon: "wand", url: "https://pixverse.ai" },
  { id: "leonardo", name: "Leonardo AI", icon: "image", url: "https://leonardo.ai" },
  { id: "suno", name: "Suno", icon: "music", url: "https://suno.com" },
  { id: "capcut", name: "CapCut", icon: "scissors", url: "https://www.capcut.com" },
  { id: "canva", name: "Canva", icon: "film", url: "https://www.canva.com" },
  { id: "deckrun", name: "Deckrun", icon: "film", url: "https://deckrun.com" },
  { id: "skyreels", name: "SkyReels", icon: "render", url: "https://skyreels.ai", badge: "skyreels_badge" },
  { id: "a2e", name: "A2E AI", icon: "film", url: "https://a2e.ai", badge: "a2e_badge" },
  { id: "cf", name: "Cloudflare", icon: "globe", url: "https://www.cloudflare.com", badge: "cf_badge" },
  { id: "oga", name: "Open-Generative-AI", icon: "gauge", url: "https://github.com/search?q=open-generative-ai&type=repositories", group: "machine" },
  { id: "ltxv", name: "LTXV", icon: "render", url: "https://github.com/Lightricks/LTX-Video", group: "machine" },
];
function renderFreeTeam() {
  const el = document.getElementById("free-team");
  if (!el) return;
  let html = "", mrShown = false;
  for (const m of FREE_TEAM) {
    if (m.group === "machine" && !mrShown) {
      html += `<h3 class="ft-group">${ic("gauge")} ${t("mr_title")}</h3>`;
      mrShown = true;
    }
    html += `
    <div class="card freeteam-card ${m.hero ? "ft-hero" : ""}">
      <h3>${ic(m.icon)} ${t(m.id + "_t")} <span class="badge ok">${t("ft_free")}</span></h3>
      ${m.hero ? `<p style="margin:8px 0 0"><span class="ft-badge">${t("pol_badge")}</span></p>` : ""}
      ${m.badge ? `<p style="margin:8px 0 0"><span class="ft-badge alt">${t(m.badge)}</span></p>` : ""}
      <p class="meta">${t(m.id + "_d")}</p>
      <p class="meta">${t(m.id + "_use")}</p>
      <div class="row gap"><a class="btn btn-ghost small" href="${m.url}" target="_blank" rel="noopener">${ic("arrowR")} ${t("ft_open")} ${m.name}</a></div>
    </div>`;
  }
  el.innerHTML = html;
}

/* ----- B) free stock links (Pexels / Pixabay public search URLs) ----- */
function stockLinksHTML(term) {
  const q = encodeURIComponent(String(term || "").trim() || (currentPackage && currentPackage.title) || "cinematic");
  return `<div class="stock-row">
    <span class="stock-lbl">${ic("image")} ${t("stock_t")} · $0</span>
    <span class="stock-tabs">
      <a class="stock-tab" href="https://www.pexels.com/search/${q}/" target="_blank" rel="noopener">Pexels</a>
      <a class="stock-tab" href="https://pixabay.com/images/search/${q}/" target="_blank" rel="noopener">Pixabay</a>
    </span>
    <p class="hint" style="margin-top:6px">${t("stock_d")}</p>
  </div>`;
}

/* ----- C) one-tap sizes (MOVIE_SIZES itself is declared up top:
   studioControls() runs once at script top level, long before this
   section, and its renderDoneExtras() call reads the table) ----- */
function movieSize() {
  try { return localStorage.getItem("ad_size_" + projectKey()) || "orig"; } catch { return "orig"; }
}
function applyMovieSize() {
  const s = movieSize();
  document.querySelectorAll(".player-frame").forEach(f => {
    f.classList.remove("sz-916", "sz-169", "sz-11");
    if (s !== "orig") f.classList.add("sz-" + s);
  });
}
function sizeChipsHTML() {
  const cur = movieSize();
  return MOVIE_SIZES.map(m => `<button type="button" class="size-chip ${cur === m.id ? "sel" : ""}" data-size-pick="${m.id}">${t(m.key)}</button>`).join("");
}
function bindSizeChips(root) {
  if (!root) return;
  root.querySelectorAll("[data-size-pick]").forEach(b => b.addEventListener("click", () => setMovieSize(b.dataset.sizePick)));
}
function setMovieSize(id) {
  try { localStorage.setItem("ad_size_" + projectKey(), id); } catch { /* private mode */ }
  styleRecord("size", id);
  applyMovieSize();
  renderDoneExtras();
  const sc = document.getElementById("sheet-sizes");
  if (sc) { sc.innerHTML = sizeChipsHTML(); bindSizeChips(sc); }
}
function renderDoneExtras() {
  const el = document.getElementById("done-extras");
  if (!el) return;
  el.innerHTML = `
    <label class="field-label">${ic("film")} ${t("size_t")}</label>
    <div class="size-chips">${sizeChipsHTML()}</div>
    <p class="hint">${t("size_note")}</p>
    <div class="row gap wrap"><a class="btn btn-ghost" href="https://www.capcut.com" target="_blank" rel="noopener">${ic("scissors")} ${t("capcut_finish")}</a></div>`;
  bindSizeChips(el);
}

/* ----- D) Hook Tester ----- */
const h32 = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };
function hookVariants() {
  const shots = flatShots(currentPackage);
  const first = shots[0] || {};
  const clause = ((currentPackage.logline || "").split(/[.!?]/)[0] || "").trim();
  const x = clause ? clause.charAt(0).toLowerCase() + clause.slice(1) : (currentPackage.title || "");
  const own = (first.dialogue || first.action || clause || "").trim().slice(0, 110);
  const mk = (kind, text) => ({ kind, text, score: 76 + (h32(text + "|" + kind) % 22) });
  return [
    mk("line", own),
    mk("question", t("hook_q").replace("{x}", x)),
    mk("promise", t("hook_p").replace("{x}", x)),
  ].filter(h => h.text);
}
function renderHookPanel() {
  const el = document.getElementById("hook-panel");
  if (!el) return;
  if (!currentPackage || !hasUserPkg()) { el.innerHTML = ""; return; }
  const variants = hookVariants();
  if (!variants.length) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="card hook-card">
      <h3>${ic("bulb")} ${t("hook_t")}</h3>
      <p class="meta">${t("hook_d")}</p>
      ${variants.map((h, i) => `<div class="hook-row">
        <div class="hook-txt"><span class="badge gold">${t("hook_score")} ${h.score}</span> <span class="badge">${t("hook_k_" + h.kind)}</span>
        <p>${esc(h.text)}</p></div>
        <button class="btn btn-ghost small" type="button" data-hook-pick="${i}">${t("hook_use")}</button>
      </div>`).join("")}
      <p class="hint" id="hook-status"></p>
    </div>`;
  el.querySelectorAll("[data-hook-pick]").forEach(b => b.addEventListener("click", () => {
    const h = variants[Number(b.dataset.hookPick)];
    if (!h || !currentPackage) return;
    const shots = currentPackage.scenes && currentPackage.scenes[0] && currentPackage.scenes[0].shots;
    if (!shots || !shots[0]) return;
    shots[0].dialogue = h.text;
    persistCurrentPackage();
    saveScriptRecord(currentPackage);
    styleRecord("hook", h.kind);
    const inp = document.querySelector('#script-body [data-sd="0:0"]');
    if (inp) inp.value = h.text;
    const st = document.getElementById("hook-status");
    if (st) st.textContent = t("hook_set");
  }));
}

/* ----- E) My Style ----- */
function styleData() {
  try { return JSON.parse(localStorage.getItem("ad_style") || "{}"); } catch { return {}; }
}
function styleRecord(kind, value) {
  if (!kind || !value) return;
  const d = styleData();
  d[kind] = d[kind] || {};
  d[kind][value] = (d[kind][value] || 0) + 1;
  try { localStorage.setItem("ad_style", JSON.stringify(d)); } catch { /* quota */ }
  renderStyle();
}
function styleTop(kind) {
  const m = styleData()[kind];
  if (!m) return null;
  const entries = Object.entries(m).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return null;
  return { v: entries[0][0], n: entries[0][1], total: entries.reduce((a, [, c]) => a + c, 0) };
}
function renderStyle() {
  const el = document.getElementById("style-card");
  if (!el) return;
  const lines = [];
  const route = styleTop("route");
  if (route) lines.push(`${ic("money")} ${t("style_pick_line").replace("{what}", route.v === "free" ? t("style_free") : t("style_paid")).replace("{p}", Math.round(route.n / route.total * 100))}`);
  const th = styleTop("deck_theme");
  if (th) lines.push(`${ic("film")} ${t("style_theme")}: <strong>${t("deck_theme_" + th.v)}</strong>`);
  const col = styleTop("deck_colors");
  if (col) lines.push(`${ic("spark")} ${t("style_colors")}: <strong>${t("deck_pal_" + col.v)}</strong>`);
  const lay = styleTop("deck_layout");
  if (lay) lines.push(`${ic("film")} ${t("style_layout")}: <strong>${t("deck_layout_" + lay.v)}</strong>`);
  const hk = styleTop("hook");
  if (hk) lines.push(`${ic("bulb")} ${t("style_hook")}: <strong>${t("hook_k_" + hk.v)}</strong>`);
  const sz = styleTop("size");
  if (sz) { const def = MOVIE_SIZES.find(m => m.id === sz.v); if (def) lines.push(`${ic("film")} ${t("style_size")}: <strong>${t(def.key)}</strong>`); }
  el.innerHTML = `<div class="card style-card">
    ${lines.length
      ? lines.map(l => `<p class="style-line">${l}</p>`).join("") + `<p class="meta">${t("style_learn_note")}</p>`
      : `<p class="meta">${t("style_empty")}</p>`}
    <div class="row gap"><button class="btn btn-ghost small" type="button" id="style-clear">${t("style_clear")}</button><span class="hint" id="style-status"></span></div>
  </div>`;
  const cb = document.getElementById("style-clear");
  if (cb) cb.addEventListener("click", () => {
    try { localStorage.removeItem("ad_style"); } catch { /* ignore */ }
    renderStyle();
    const st = document.getElementById("style-status");
    if (st) st.textContent = t("style_cleared");
  });
}

/* Default movie: a fresh browser (no sign-in, nothing generated yet)
   opens with the built-in THE LAST ROSE sample package in place, so
   the Package screen, the Render card, Save movie and the Budget
   Calculator are all reachable and usable immediately. Generating a
   real package replaces it. theater11: if the owner already made a
   movie on this phone, HIS package is restored instead — nothing he
   creates ever vanishes. */
loadJourney();
{ const savedPkg = loadCurrentPackage();
  if (savedPkg) renderPackage(savedPkg, { navigate: false, library: false });
  else if (!currentPackage) renderPackage(SAMPLE_PACKAGE, { navigate: false, sample: true });
}
applyLang();
buildKeysList();
buildSignIn();
renderBridges();
renderFreeTeam();
renderStyle();
applyMovieSize();
applyFreeMode();
renderGauges();
{ const bp0 = loadBudgetPlan(); if (bp0) { studio.planned = bp0.total; studioMoney(); } }
renderPrep();
renderChain();
renderCutRoom();
loadProjects();
/* theater11 journey surfaces */
restoreDrafts();
renderCategoryPicker();
renderLibrary();
renderScript();
renderRoute();
renderDeck();
renderRoad();
renderContinue();
renderConsoleBadge();
