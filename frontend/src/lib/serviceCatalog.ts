// Companies VaultGuru can recognize from an item's title, website or a
// connection string's host, so every key, password and login for one company
// lands in one collection. Pure data + matching; runs on the device.
//
// aliases: lowercase, letters/digits only ("googleads", "aws"). A title matches
// an alias word-for-word (or as consecutive words joined: "Google Ads" ->
// "googleads"); aliases of 6+ characters also match the start of a word
// ("razorpaytest"). domains: matched as host suffixes ("api.razorpay.com").

export type ServiceGroup =
  | 'Payments' | 'Cloud & hosting' | 'Domains & DNS' | 'AI' | 'Developer tools' | 'Databases'
  | 'Email & SMS' | 'Messaging' | 'Social & ads' | 'Marketing & CRM' | 'E-commerce' | 'Productivity'
  | 'Design' | 'Analytics & SEO' | 'Auth & identity' | 'Maps & location' | 'Logistics' | 'Finance & accounting'
  | 'Storage & media' | 'Websites & CMS' | 'Microsoft' | 'Google' | 'Other';

export interface Service {
  name: string;
  group: ServiceGroup;
  url: string;
  aliases: string[];
  domains: string[];
}

const s = (name: string, group: ServiceGroup, url: string, aliases: string[], domains: string[] = []): Service => ({ name, group, url, aliases, domains });

export const SERVICES: Service[] = [
  // Payments (incl. India)
  s('Razorpay', 'Payments', 'https://dashboard.razorpay.com/', ['razorpay', 'rzp', 'razorpayx'], ['razorpay.com']),
  s('Stripe', 'Payments', 'https://dashboard.stripe.com/', ['stripe'], ['stripe.com']),
  s('PayPal', 'Payments', 'https://www.paypal.com/signin', ['paypal', 'braintree'], ['paypal.com', 'braintreegateway.com']),
  s('Paytm', 'Payments', 'https://dashboard.paytm.com/', ['paytm', 'paytmbusiness'], ['paytm.com', 'paytm.in']),
  s('PhonePe', 'Payments', 'https://business.phonepe.com/', ['phonepe'], ['phonepe.com']),
  s('Cashfree', 'Payments', 'https://merchant.cashfree.com/', ['cashfree'], ['cashfree.com']),
  s('PayU', 'Payments', 'https://onboarding.payu.in/', ['payu', 'payumoney'], ['payu.in', 'payumoney.com']),
  s('CCAvenue', 'Payments', 'https://dashboard.ccavenue.com/', ['ccavenue'], ['ccavenue.com']),
  s('Instamojo', 'Payments', 'https://www.instamojo.com/', ['instamojo'], ['instamojo.com']),
  s('Juspay', 'Payments', 'https://portal.juspay.in/', ['juspay', 'hypercheckout'], ['juspay.in']),
  s('BillDesk', 'Payments', 'https://www.billdesk.com/', ['billdesk'], ['billdesk.com']),
  s('Easebuzz', 'Payments', 'https://dashboard.easebuzz.in/', ['easebuzz'], ['easebuzz.in']),
  s('Square', 'Payments', 'https://squareup.com/dashboard', ['squareup'], ['squareup.com']),
  s('Adyen', 'Payments', 'https://ca-live.adyen.com/', ['adyen'], ['adyen.com']),
  s('Mollie', 'Payments', 'https://my.mollie.com/', ['mollie'], ['mollie.com']),
  s('Paystack', 'Payments', 'https://dashboard.paystack.com/', ['paystack'], ['paystack.com', 'paystack.co']),
  s('Flutterwave', 'Payments', 'https://dashboard.flutterwave.com/', ['flutterwave'], ['flutterwave.com']),
  s('Checkout.com', 'Payments', 'https://dashboard.checkout.com/', ['checkoutcom'], ['checkout.com']),
  s('Lemon Squeezy', 'Payments', 'https://app.lemonsqueezy.com/', ['lemonsqueezy'], ['lemonsqueezy.com']),
  s('Paddle', 'Payments', 'https://vendors.paddle.com/', ['paddle'], ['paddle.com']),
  s('Plaid', 'Payments', 'https://dashboard.plaid.com/', ['plaid'], ['plaid.com']),
  s('Wise', 'Payments', 'https://wise.com/login', ['transferwise'], ['wise.com']),
  s('Payoneer', 'Payments', 'https://login.payoneer.com/', ['payoneer'], ['payoneer.com']),
  s('Coinbase', 'Payments', 'https://www.coinbase.com/', ['coinbase', 'coinbasecommerce'], ['coinbase.com']),
  s('GoCardless', 'Payments', 'https://manage.gocardless.com/', ['gocardless'], ['gocardless.com']),

  // Cloud & hosting
  s('AWS', 'Cloud & hosting', 'https://console.aws.amazon.com/', ['aws', 'amazonwebservices', 's3', 'ec2', 'rds', 'lightsail', 'cloudfront', 'ses', 'route53'], ['amazonaws.com', 'aws.amazon.com', 'awsapps.com']),
  s('Microsoft Azure', 'Cloud & hosting', 'https://portal.azure.com/', ['azure', 'msazure'], ['azure.com', 'windows.net', 'azurewebsites.net', 'azure-api.net']),
  s('Google Cloud', 'Cloud & hosting', 'https://console.cloud.google.com/', ['googlecloud', 'gcp', 'googleapi', 'googleapis', 'gcloud'], ['cloud.google.com', 'googleapis.com', 'appspot.com']),
  s('Firebase', 'Cloud & hosting', 'https://console.firebase.google.com/', ['firebase', 'fcm'], ['firebaseio.com', 'firebaseapp.com', 'web.app']),
  s('Supabase', 'Databases', 'https://supabase.com/dashboard', ['supabase'], ['supabase.co', 'supabase.com']),
  s('DigitalOcean', 'Cloud & hosting', 'https://cloud.digitalocean.com/', ['digitalocean'], ['digitalocean.com', 'digitaloceanspaces.com', 'ondigitalocean.app']),
  s('Vercel', 'Cloud & hosting', 'https://vercel.com/', ['vercel', 'zeit'], ['vercel.com', 'vercel.app']),
  s('Netlify', 'Cloud & hosting', 'https://app.netlify.com/', ['netlify'], ['netlify.com', 'netlify.app']),
  s('Render', 'Cloud & hosting', 'https://dashboard.render.com/', ['rendercom'], ['render.com', 'onrender.com']),
  s('Railway', 'Cloud & hosting', 'https://railway.app/', ['railway'], ['railway.app', 'up.railway.app']),
  s('Heroku', 'Cloud & hosting', 'https://dashboard.heroku.com/', ['heroku'], ['heroku.com', 'herokuapp.com']),
  s('Fly.io', 'Cloud & hosting', 'https://fly.io/dashboard', ['flyio'], ['fly.io', 'fly.dev']),
  s('Cloudflare', 'Cloud & hosting', 'https://dash.cloudflare.com/', ['cloudflare', 'cloudflarer2'], ['cloudflare.com', 'workers.dev', 'pages.dev', 'r2.cloudflarestorage.com']),
  s('Linode', 'Cloud & hosting', 'https://cloud.linode.com/', ['linode', 'akamaicloud'], ['linode.com']),
  s('Vultr', 'Cloud & hosting', 'https://my.vultr.com/', ['vultr'], ['vultr.com']),
  s('Hetzner', 'Cloud & hosting', 'https://console.hetzner.cloud/', ['hetzner'], ['hetzner.com', 'hetzner.cloud']),
  s('OVHcloud', 'Cloud & hosting', 'https://www.ovh.com/manager/', ['ovh', 'ovhcloud'], ['ovh.com', 'ovhcloud.com']),
  s('Oracle Cloud', 'Cloud & hosting', 'https://cloud.oracle.com/', ['oraclecloud'], ['oraclecloud.com']),
  s('Alibaba Cloud', 'Cloud & hosting', 'https://account.alibabacloud.com/', ['alibabacloud', 'aliyun'], ['alibabacloud.com', 'aliyun.com']),
  s('IBM Cloud', 'Cloud & hosting', 'https://cloud.ibm.com/', ['ibmcloud'], ['cloud.ibm.com']),
  s('Hostinger', 'Cloud & hosting', 'https://hpanel.hostinger.com/', ['hostinger', 'hpanel'], ['hostinger.com', 'hostinger.in']),
  s('Bluehost', 'Cloud & hosting', 'https://my.bluehost.com/', ['bluehost'], ['bluehost.com', 'bluehost.in']),
  s('SiteGround', 'Cloud & hosting', 'https://my.siteground.com/', ['siteground'], ['siteground.com']),
  s('A2 Hosting', 'Cloud & hosting', 'https://my.a2hosting.com/', ['a2hosting'], ['a2hosting.com']),
  s('Kinsta', 'Cloud & hosting', 'https://my.kinsta.com/', ['kinsta'], ['kinsta.com']),
  s('WP Engine', 'Cloud & hosting', 'https://my.wpengine.com/', ['wpengine'], ['wpengine.com']),
  s('Cloudways', 'Cloud & hosting', 'https://platform.cloudways.com/', ['cloudways'], ['cloudways.com']),
  s('cPanel', 'Cloud & hosting', '', ['cpanel', 'capnel', 'whm'], []),
  s('Plesk', 'Cloud & hosting', '', ['plesk'], []),
  s('Webmail', 'Email & SMS', '', ['webmail', 'roundcube', 'horde'], []),
  s('Docker Hub', 'Developer tools', 'https://hub.docker.com/', ['docker', 'dockerhub'], ['docker.com', 'docker.io']),

  // Domains & DNS
  s('GoDaddy', 'Domains & DNS', 'https://sso.godaddy.com/', ['godaddy'], ['godaddy.com']),
  s('Namecheap', 'Domains & DNS', 'https://www.namecheap.com/myaccount/login/', ['namecheap'], ['namecheap.com']),
  s('Spaceship', 'Domains & DNS', 'https://www.spaceship.com/', ['spaceship'], ['spaceship.com']),
  s('Reseller Club', 'Domains & DNS', 'https://manage.resellerclub.com/', ['resellerclub'], ['resellerclub.com']),
  s('BigRock', 'Domains & DNS', 'https://www.bigrock.in/', ['bigrock'], ['bigrock.in']),
  s('Porkbun', 'Domains & DNS', 'https://porkbun.com/account/login', ['porkbun'], ['porkbun.com']),
  s('Google Domains / Squarespace Domains', 'Domains & DNS', 'https://domains.squarespace.com/', ['googledomains', 'squarespacedomains'], ['domains.google', 'domains.squarespace.com']),
  s('Name.com', 'Domains & DNS', 'https://www.name.com/account/login', ['namecom'], ['name.com']),
  s('Dynadot', 'Domains & DNS', 'https://www.dynadot.com/', ['dynadot'], ['dynadot.com']),

  // AI
  s('OpenAI', 'AI', 'https://platform.openai.com/', ['openai', 'chatgpt', 'gpt', 'gpt4', 'dalle', 'whisper'], ['openai.com', 'chatgpt.com']),
  s('Anthropic', 'AI', 'https://console.anthropic.com/', ['anthropic', 'claude'], ['anthropic.com', 'claude.ai']),
  s('Google Gemini', 'AI', 'https://aistudio.google.com/', ['gemini', 'aistudio', 'googleaistudio', 'bard', 'vertexai'], ['aistudio.google.com', 'generativelanguage.googleapis.com']),
  s('Groq', 'AI', 'https://console.groq.com/', ['groq'], ['groq.com']),
  s('Perplexity', 'AI', 'https://www.perplexity.ai/settings/api', ['perplexity', 'pplx'], ['perplexity.ai']),
  s('xAI', 'AI', 'https://console.x.ai/', ['xai', 'grok'], ['x.ai']),
  s('DeepSeek', 'AI', 'https://platform.deepseek.com/', ['deepseek'], ['deepseek.com']),
  s('Mistral AI', 'AI', 'https://console.mistral.ai/', ['mistral', 'mistralai'], ['mistral.ai']),
  s('Cohere', 'AI', 'https://dashboard.cohere.com/', ['cohere'], ['cohere.com', 'cohere.ai']),
  s('Hugging Face', 'AI', 'https://huggingface.co/settings/tokens', ['huggingface', 'hf'], ['huggingface.co']),
  s('Replicate', 'AI', 'https://replicate.com/', ['replicate'], ['replicate.com']),
  s('Together AI', 'AI', 'https://api.together.xyz/', ['togetherai'], ['together.xyz', 'together.ai']),
  s('Fireworks AI', 'AI', 'https://fireworks.ai/account/api-keys', ['fireworks', 'fireworksai'], ['fireworks.ai']),
  s('OpenRouter', 'AI', 'https://openrouter.ai/keys', ['openrouter'], ['openrouter.ai']),
  s('ElevenLabs', 'AI', 'https://elevenlabs.io/app/settings/api-keys', ['elevenlabs', '11labs'], ['elevenlabs.io']),
  s('AssemblyAI', 'AI', 'https://www.assemblyai.com/app', ['assemblyai'], ['assemblyai.com']),
  s('Deepgram', 'AI', 'https://console.deepgram.com/', ['deepgram'], ['deepgram.com']),
  s('Stability AI', 'AI', 'https://platform.stability.ai/', ['stabilityai', 'stablediffusion'], ['stability.ai']),
  s('Pinecone', 'AI', 'https://app.pinecone.io/', ['pinecone'], ['pinecone.io']),
  s('LangSmith', 'AI', 'https://smith.langchain.com/', ['langsmith', 'langchain'], ['langchain.com']),
  s('Weights & Biases', 'AI', 'https://wandb.ai/authorize', ['wandb', 'weightsandbiases'], ['wandb.ai']),
  s('Midjourney', 'AI', 'https://www.midjourney.com/', ['midjourney'], ['midjourney.com']),
  s('Runway', 'AI', 'https://app.runwayml.com/', ['runwayml'], ['runwayml.com']),
  s('HeyGen', 'AI', 'https://app.heygen.com/', ['heygen'], ['heygen.com']),

  // Developer tools
  s('GitHub', 'Developer tools', 'https://github.com/login', ['github', 'githubactions', 'gh'], ['github.com', 'githubusercontent.com']),
  s('GitLab', 'Developer tools', 'https://gitlab.com/users/sign_in', ['gitlab'], ['gitlab.com']),
  s('Bitbucket', 'Developer tools', 'https://bitbucket.org/', ['bitbucket'], ['bitbucket.org']),
  s('Atlassian', 'Developer tools', 'https://id.atlassian.com/', ['atlassian', 'jira', 'confluence'], ['atlassian.com', 'atlassian.net']),
  s('npm', 'Developer tools', 'https://www.npmjs.com/login', ['npm', 'npmjs'], ['npmjs.com', 'npmjs.org']),
  s('PyPI', 'Developer tools', 'https://pypi.org/account/login/', ['pypi'], ['pypi.org']),
  s('RubyGems', 'Developer tools', 'https://rubygems.org/sign_in', ['rubygems'], ['rubygems.org']),
  s('Packagist', 'Developer tools', 'https://packagist.org/login/', ['packagist', 'composer'], ['packagist.org']),
  s('NuGet', 'Developer tools', 'https://www.nuget.org/', ['nuget'], ['nuget.org']),
  s('JFrog', 'Developer tools', 'https://jfrog.com/', ['jfrog', 'artifactory'], ['jfrog.io', 'jfrog.com']),
  s('CircleCI', 'Developer tools', 'https://app.circleci.com/', ['circleci'], ['circleci.com']),
  s('Travis CI', 'Developer tools', 'https://app.travis-ci.com/', ['travisci'], ['travis-ci.com']),
  s('Buildkite', 'Developer tools', 'https://buildkite.com/', ['buildkite'], ['buildkite.com']),
  s('Jenkins', 'Developer tools', '', ['jenkins'], []),
  s('SonarQube', 'Developer tools', 'https://sonarcloud.io/', ['sonarqube', 'sonarcloud', 'sonar'], ['sonarcloud.io']),
  s('Snyk', 'Developer tools', 'https://app.snyk.io/', ['snyk'], ['snyk.io']),
  s('Sentry', 'Developer tools', 'https://sentry.io/', ['sentry'], ['sentry.io']),
  s('Datadog', 'Developer tools', 'https://app.datadoghq.com/', ['datadog'], ['datadoghq.com', 'datadoghq.eu']),
  s('New Relic', 'Developer tools', 'https://one.newrelic.com/', ['newrelic'], ['newrelic.com']),
  s('Grafana', 'Developer tools', 'https://grafana.com/', ['grafana', 'grafanacloud'], ['grafana.com', 'grafana.net']),
  s('PagerDuty', 'Developer tools', 'https://app.pagerduty.com/', ['pagerduty'], ['pagerduty.com']),
  s('Postman', 'Developer tools', 'https://go.postman.co/', ['postman'], ['postman.com', 'getpostman.com']),
  s('Terraform Cloud', 'Developer tools', 'https://app.terraform.io/', ['terraform', 'terraformcloud'], ['terraform.io', 'hashicorp.cloud']),
  s('HashiCorp Vault', 'Developer tools', '', ['hashicorpvault', 'vaultproject'], []),
  s('Pulumi', 'Developer tools', 'https://app.pulumi.com/', ['pulumi'], ['pulumi.com']),
  s('Doppler', 'Developer tools', 'https://dashboard.doppler.com/', ['doppler'], ['doppler.com']),
  s('Infisical', 'Developer tools', 'https://app.infisical.com/', ['infisical'], ['infisical.com']),
  s('Expo', 'Developer tools', 'https://expo.dev/', ['expo'], ['expo.dev']),
  s('Apple Developer', 'Developer tools', 'https://developer.apple.com/account', ['appledeveloper', 'appstoreconnect', 'apns', 'testflight'], ['developer.apple.com', 'appstoreconnect.apple.com']),
  s('Google Play Console', 'Developer tools', 'https://play.google.com/console', ['playconsole', 'googleplay', 'playstore'], ['play.google.com']),
  s('Codemagic', 'Developer tools', 'https://codemagic.io/', ['codemagic'], ['codemagic.io']),
  s('Replit', 'Developer tools', 'https://replit.com/', ['replit'], ['replit.com']),
  s('Ngrok', 'Developer tools', 'https://dashboard.ngrok.com/', ['ngrok'], ['ngrok.com']),
  s('NocoDB', 'Databases', '', ['nocodb'], ['nocodb.com']),
  s('Laravel', 'Developer tools', '', ['laravel', 'envoyer'], ['laravel.com']),

  // Databases
  s('MongoDB Atlas', 'Databases', 'https://cloud.mongodb.com/', ['mongodb', 'mongo'], ['mongodb.net', 'mongodb.com']),
  s('PlanetScale', 'Databases', 'https://app.planetscale.com/', ['planetscale'], ['psdb.cloud', 'planetscale.com']),
  s('Neon', 'Databases', 'https://console.neon.tech/', ['neon', 'neondb'], ['neon.tech']),
  s('Upstash', 'Databases', 'https://console.upstash.com/', ['upstash'], ['upstash.io']),
  s('Redis Cloud', 'Databases', 'https://app.redislabs.com/', ['redis', 'redislabs', 'rediscloud'], ['redislabs.com', 'redis-cloud.com', 'redns.redis-cloud.com']),
  s('Turso', 'Databases', 'https://app.turso.tech/', ['turso'], ['turso.io', 'turso.tech']),
  s('CockroachDB', 'Databases', 'https://cockroachlabs.cloud/', ['cockroachdb', 'cockroach'], ['cockroachlabs.cloud']),
  s('Aiven', 'Databases', 'https://console.aiven.io/', ['aiven'], ['aivencloud.com']),
  s('ElephantSQL', 'Databases', '', ['elephantsql'], ['elephantsql.com']),
  s('Snowflake', 'Databases', 'https://app.snowflake.com/', ['snowflake'], ['snowflakecomputing.com']),
  s('Databricks', 'Databases', 'https://accounts.cloud.databricks.com/', ['databricks'], ['databricks.com', 'cloud.databricks.com']),
  s('Elastic Cloud', 'Databases', 'https://cloud.elastic.co/', ['elastic', 'elasticsearch', 'elasticcloud', 'kibana'], ['elastic.co', 'elastic-cloud.com']),
  s('Algolia', 'Databases', 'https://dashboard.algolia.com/', ['algolia'], ['algolia.com', 'algolia.net', 'algolianet.com']),
  s('Airtable', 'Productivity', 'https://airtable.com/', ['airtable'], ['airtable.com']),
  s('Appwrite', 'Databases', 'https://cloud.appwrite.io/', ['appwrite'], ['appwrite.io']),
  s('Convex', 'Databases', 'https://dashboard.convex.dev/', ['convex'], ['convex.dev', 'convex.cloud']),
  s('Pocketbase', 'Databases', '', ['pocketbase'], []),
  s('phpMyAdmin', 'Databases', '', ['phpmyadmin'], []),

  // Email & SMS
  s('SendGrid', 'Email & SMS', 'https://app.sendgrid.com/', ['sendgrid'], ['sendgrid.com', 'sendgrid.net']),
  s('Mailgun', 'Email & SMS', 'https://app.mailgun.com/', ['mailgun'], ['mailgun.com', 'mailgun.org']),
  s('Mailchimp', 'Email & SMS', 'https://login.mailchimp.com/', ['mailchimp', 'mandrill'], ['mailchimp.com', 'mandrillapp.com']),
  s('Brevo', 'Email & SMS', 'https://app.brevo.com/', ['brevo', 'sendinblue'], ['brevo.com', 'sendinblue.com']),
  s('Postmark', 'Email & SMS', 'https://account.postmarkapp.com/', ['postmark'], ['postmarkapp.com']),
  s('SparkPost', 'Email & SMS', 'https://app.sparkpost.com/', ['sparkpost'], ['sparkpost.com']),
  s('Resend', 'Email & SMS', 'https://resend.com/', ['resend'], ['resend.com']),
  s('Amazon SES', 'Email & SMS', 'https://console.aws.amazon.com/ses/', ['amazonses', 'awsses'], ['email-smtp.amazonaws.com']),
  s('Zoho Mail', 'Email & SMS', 'https://mail.zoho.com/', ['zohomail'], ['mail.zoho.com', 'zoho.in']),
  s('Zoho Campaigns', 'Marketing & CRM', 'https://campaigns.zoho.com/', ['zohocampaigns'], ['campaigns.zoho.com']),
  s('Sender.net', 'Email & SMS', 'https://app.sender.net/', ['sendernet'], ['sender.net']),
  s('Mailerlite', 'Email & SMS', 'https://dashboard.mailerlite.com/', ['mailerlite'], ['mailerlite.com']),
  s('Mailbite', 'Email & SMS', 'https://mailbite.io/', ['mailbite'], ['mailbite.io']),
  s('ConvertKit / Kit', 'Email & SMS', 'https://app.kit.com/', ['convertkit', 'kitcom'], ['convertkit.com', 'kit.com']),
  s('Instantly', 'Email & SMS', 'https://app.instantly.ai/', ['instantly'], ['instantly.ai']),
  s('Lemlist', 'Email & SMS', 'https://app.lemlist.com/', ['lemlist'], ['lemlist.com']),
  s('KickBox', 'Email & SMS', 'https://app.kickbox.com/', ['kickbox'], ['kickbox.com']),
  s('NeverBounce', 'Email & SMS', 'https://app.neverbounce.com/', ['neverbounce'], ['neverbounce.com']),
  s('ZeroBounce', 'Email & SMS', 'https://www.zerobounce.net/', ['zerobounce'], ['zerobounce.net']),
  s('QuickEmailVerification', 'Email & SMS', 'https://quickemailverification.com/', ['quickemailverification'], ['quickemailverification.com']),
  s('Twilio', 'Email & SMS', 'https://console.twilio.com/', ['twilio'], ['twilio.com']),
  s('Vonage', 'Email & SMS', 'https://dashboard.nexmo.com/', ['vonage', 'nexmo'], ['vonage.com', 'nexmo.com']),
  s('Plivo', 'Email & SMS', 'https://console.plivo.com/', ['plivo'], ['plivo.com']),
  s('MSG91', 'Email & SMS', 'https://control.msg91.com/', ['msg91'], ['msg91.com']),
  s('Exotel', 'Email & SMS', 'https://my.exotel.com/', ['exotel'], ['exotel.com', 'exotel.in']),
  s('Gupshup', 'Messaging', 'https://www.gupshup.io/', ['gupshup'], ['gupshup.io']),
  s('Textlocal', 'Email & SMS', 'https://www.textlocal.in/', ['textlocal'], ['textlocal.in']),
  s('Fast2SMS', 'Email & SMS', 'https://www.fast2sms.com/', ['fast2sms'], ['fast2sms.com']),
  s('Kaleyra', 'Email & SMS', 'https://www.kaleyra.com/', ['kaleyra', 'solutionsinfini'], ['kaleyra.com']),

  // Messaging
  s('Slack', 'Messaging', 'https://slack.com/signin', ['slack'], ['slack.com']),
  s('Discord', 'Messaging', 'https://discord.com/developers/applications', ['discord'], ['discord.com', 'discordapp.com']),
  s('Telegram', 'Messaging', 'https://t.me/BotFather', ['telegram', 'telegrambot'], ['telegram.org', 't.me']),
  s('WhatsApp Business', 'Messaging', 'https://business.whatsapp.com/', ['whatsapp', 'whatsappbusiness', 'wabusiness'], ['whatsapp.com', 'whatsapp.net']),
  s('Interakt', 'Messaging', 'https://app.interakt.ai/', ['interakt'], ['interakt.ai', 'interakt.shop']),
  s('WATI', 'Messaging', 'https://app.wati.io/', ['wati'], ['wati.io']),
  s('AiSensy', 'Messaging', 'https://app.aisensy.com/', ['aisensy'], ['aisensy.com']),
  s('Intercom', 'Messaging', 'https://app.intercom.com/', ['intercom'], ['intercom.com', 'intercom.io']),
  s('Crisp', 'Messaging', 'https://app.crisp.chat/', ['crisp'], ['crisp.chat']),
  s('Tawk.to', 'Messaging', 'https://dashboard.tawk.to/', ['tawk', 'tawkto'], ['tawk.to']),
  s('Pusher', 'Messaging', 'https://dashboard.pusher.com/', ['pusher'], ['pusher.com']),
  s('Ably', 'Messaging', 'https://ably.com/accounts', ['ably'], ['ably.com', 'ably.io']),
  s('Zoom', 'Messaging', 'https://zoom.us/signin', ['zoom'], ['zoom.us']),
  s('Agora', 'Messaging', 'https://console.agora.io/', ['agora'], ['agora.io']),

  // Social & ads
  s('Meta', 'Social & ads', 'https://business.facebook.com/', ['meta', 'metabusiness', 'metabusinesssuite', 'businessmanager', 'metaads', 'facebookads', 'fbads'], ['business.facebook.com', 'developers.facebook.com']),
  s('Facebook', 'Social & ads', 'https://www.facebook.com/', ['facebook', 'fb'], ['facebook.com', 'fb.com']),
  s('Instagram', 'Social & ads', 'https://www.instagram.com/', ['instagram', 'insta', 'ig'], ['instagram.com']),
  s('Threads', 'Social & ads', 'https://www.threads.net/', ['threads'], ['threads.net']),
  s('LinkedIn', 'Social & ads', 'https://www.linkedin.com/', ['linkedin', 'linkedinads'], ['linkedin.com']),
  s('X (Twitter)', 'Social & ads', 'https://x.com/', ['twitter', 'x', 'xcom', 'tweetdeck'], ['twitter.com', 'x.com']),
  s('YouTube', 'Social & ads', 'https://studio.youtube.com/', ['youtube', 'yt', 'youtubestudio'], ['youtube.com']),
  s('Pinterest', 'Social & ads', 'https://www.pinterest.com/', ['pinterest'], ['pinterest.com']),
  s('TikTok', 'Social & ads', 'https://www.tiktok.com/', ['tiktok', 'tiktokads'], ['tiktok.com']),
  s('Snapchat', 'Social & ads', 'https://accounts.snapchat.com/', ['snapchat'], ['snapchat.com']),
  s('Reddit', 'Social & ads', 'https://www.reddit.com/', ['reddit'], ['reddit.com']),
  s('Quora', 'Social & ads', 'https://www.quora.com/', ['quora'], ['quora.com']),
  s('Medium', 'Social & ads', 'https://medium.com/', ['medium'], ['medium.com']),
  s('Behance', 'Social & ads', 'https://www.behance.net/', ['behance'], ['behance.net']),
  s('Dribbble', 'Social & ads', 'https://dribbble.com/', ['dribbble'], ['dribbble.com']),
  s('Google Ads', 'Google', 'https://ads.google.com/', ['googleads', 'adwords', 'googleadwords'], ['ads.google.com']),
  s('Microsoft Advertising', 'Social & ads', 'https://ads.microsoft.com/', ['bingads', 'microsoftads', 'microsoftadvertising'], ['ads.microsoft.com']),
  s('Taboola', 'Social & ads', 'https://ads.taboola.com/', ['taboola'], ['taboola.com']),
  s('Outbrain', 'Social & ads', 'https://my.outbrain.com/', ['outbrain'], ['outbrain.com']),
  s('Buffer', 'Social & ads', 'https://login.buffer.com/', ['buffer'], ['buffer.com']),
  s('Hootsuite', 'Social & ads', 'https://hootsuite.com/login', ['hootsuite'], ['hootsuite.com']),

  // Marketing & CRM
  s('HubSpot', 'Marketing & CRM', 'https://app.hubspot.com/', ['hubspot'], ['hubspot.com', 'hubapi.com']),
  s('Salesforce', 'Marketing & CRM', 'https://login.salesforce.com/', ['salesforce', 'sfdc'], ['salesforce.com', 'force.com']),
  s('Zoho CRM', 'Marketing & CRM', 'https://crm.zoho.com/', ['zohocrm', 'zoho', 'zohobooks', 'zohoone'], ['zoho.com', 'zohoapis.com', 'zoho.in']),
  s('Freshworks', 'Marketing & CRM', 'https://www.freshworks.com/', ['freshworks', 'freshdesk', 'freshsales', 'freshchat'], ['freshworks.com', 'freshdesk.com', 'myfreshworks.com']),
  s('Pipedrive', 'Marketing & CRM', 'https://app.pipedrive.com/', ['pipedrive'], ['pipedrive.com']),
  s('Zendesk', 'Marketing & CRM', 'https://www.zendesk.com/login/', ['zendesk'], ['zendesk.com']),
  s('Klaviyo', 'Marketing & CRM', 'https://www.klaviyo.com/login', ['klaviyo'], ['klaviyo.com']),
  s('ActiveCampaign', 'Marketing & CRM', 'https://www.activecampaign.com/login/', ['activecampaign'], ['activecampaign.com', 'api-us1.com']),
  s('Customer.io', 'Marketing & CRM', 'https://fly.customer.io/', ['customerio'], ['customer.io']),
  s('GoHighLevel', 'Marketing & CRM', 'https://app.gohighlevel.com/', ['gohighlevel', 'highlevel', 'ghl'], ['gohighlevel.com', 'leadconnectorhq.com']),
  s('LeadSquared', 'Marketing & CRM', 'https://login.leadsquared.com/', ['leadsquared'], ['leadsquared.com']),
  s('Apollo', 'Marketing & CRM', 'https://app.apollo.io/', ['apolloio'], ['apollo.io']),
  s('Lusha', 'Marketing & CRM', 'https://dashboard.lusha.com/', ['lusha'], ['lusha.com']),
  s('ZoomInfo', 'Marketing & CRM', 'https://login.zoominfo.com/', ['zoominfo'], ['zoominfo.com']),
  s('Hunter', 'Marketing & CRM', 'https://hunter.io/', ['hunterio'], ['hunter.io']),
  s('Typeform', 'Marketing & CRM', 'https://admin.typeform.com/', ['typeform'], ['typeform.com']),
  s('Calendly', 'Marketing & CRM', 'https://calendly.com/login', ['calendly'], ['calendly.com']),
  s('Cal.com', 'Marketing & CRM', 'https://app.cal.com/', ['calcom'], ['cal.com']),
  s('Zapier', 'Productivity', 'https://zapier.com/app/login', ['zapier'], ['zapier.com']),
  s('Make', 'Productivity', 'https://www.make.com/en/login', ['integromat'], ['make.com', 'integromat.com']),
  s('n8n', 'Productivity', 'https://app.n8n.cloud/', ['n8n'], ['n8n.io', 'n8n.cloud']),

  // E-commerce
  s('Shopify', 'E-commerce', 'https://accounts.shopify.com/', ['shopify'], ['shopify.com', 'myshopify.com']),
  s('WooCommerce', 'E-commerce', '', ['woocommerce', 'woo'], ['woocommerce.com']),
  s('WordPress', 'Websites & CMS', '', ['wordpress', 'wp', 'wpadmin', 'wplogin', 'jetpack'], ['wordpress.com', 'wordpress.org']),
  s('Wix', 'Websites & CMS', 'https://users.wix.com/signin', ['wix'], ['wix.com', 'wixsite.com']),
  s('Squarespace', 'Websites & CMS', 'https://account.squarespace.com/', ['squarespace'], ['squarespace.com']),
  s('Webflow', 'Websites & CMS', 'https://webflow.com/login', ['webflow'], ['webflow.com', 'webflow.io']),
  s('Magento', 'E-commerce', '', ['magento', 'adobecommerce'], ['magento.com']),
  s('BigCommerce', 'E-commerce', 'https://login.bigcommerce.com/', ['bigcommerce'], ['bigcommerce.com']),
  s('Amazon Seller Central', 'E-commerce', 'https://sellercentral.amazon.in/', ['amazon', 'sellercentral', 'amazonseller'], ['sellercentral.amazon.in', 'sellercentral.amazon.com']),
  s('Flipkart Seller', 'E-commerce', 'https://seller.flipkart.com/', ['flipkart'], ['flipkart.com']),
  s('Meesho', 'E-commerce', 'https://supplier.meesho.com/', ['meesho'], ['meesho.com']),
  s('IndiaMART', 'E-commerce', 'https://seller.indiamart.com/', ['indiamart'], ['indiamart.com']),
  s('Justdial', 'E-commerce', 'https://www.justdial.com/', ['justdial'], ['justdial.com']),
  s('Etsy', 'E-commerce', 'https://www.etsy.com/', ['etsy'], ['etsy.com']),
  s('eBay', 'E-commerce', 'https://www.ebay.com/', ['ebay'], ['ebay.com']),
  s('Gumroad', 'E-commerce', 'https://app.gumroad.com/', ['gumroad'], ['gumroad.com']),
  s('Envato', 'E-commerce', 'https://account.envato.com/', ['envato', 'themeforest', 'codecanyon'], ['envato.com', 'themeforest.net', 'codecanyon.net']),
  s('ListingPro', 'Websites & CMS', 'https://listingprowp.com/', ['listingpro'], ['listingprowp.com']),

  // Productivity
  s('Notion', 'Productivity', 'https://www.notion.so/login', ['notion'], ['notion.so', 'notion.com']),
  s('Asana', 'Productivity', 'https://app.asana.com/', ['asana'], ['asana.com']),
  s('Trello', 'Productivity', 'https://trello.com/login', ['trello'], ['trello.com']),
  s('ClickUp', 'Productivity', 'https://app.clickup.com/', ['clickup'], ['clickup.com']),
  s('Monday.com', 'Productivity', 'https://auth.monday.com/', ['mondaycom'], ['monday.com']),
  s('Linear', 'Productivity', 'https://linear.app/', [], ['linear.app']),
  s('Basecamp', 'Productivity', 'https://launchpad.37signals.com/', ['basecamp'], ['basecamp.com']),
  s('Dropbox', 'Storage & media', 'https://www.dropbox.com/login', ['dropbox'], ['dropbox.com', 'dropboxapi.com']),
  s('Box', 'Storage & media', 'https://account.box.com/login', ['boxcom'], ['box.com']),
  s('Lark', 'Productivity', 'https://www.larksuite.com/', ['lark', 'larksuite'], ['larksuite.com']),

  // Design
  s('Figma', 'Design', 'https://www.figma.com/login', ['figma'], ['figma.com']),
  s('Canva', 'Design', 'https://www.canva.com/login', ['canva'], ['canva.com']),
  s('Adobe', 'Design', 'https://account.adobe.com/', ['adobe', 'photoshop', 'illustrator', 'creativecloud', 'adobestock'], ['adobe.com']),
  s('Framer', 'Design', 'https://framer.com/', ['framer'], ['framer.com']),
  s('Freepik', 'Design', 'https://www.freepik.com/', ['freepik', 'flaticon'], ['freepik.com', 'flaticon.com']),
  s('Envato Elements', 'Design', 'https://elements.envato.com/', ['envatoelements'], ['elements.envato.com']),
  s('Shutterstock', 'Design', 'https://www.shutterstock.com/', ['shutterstock'], ['shutterstock.com']),

  // Analytics & SEO
  s('Google Analytics', 'Google', 'https://analytics.google.com/', ['googleanalytics', 'ga4'], ['analytics.google.com']),
  s('Search Console', 'Google', 'https://search.google.com/search-console', ['searchconsole', 'googlesearchconsole', 'gsc'], ['search.google.com']),
  s('Tag Manager', 'Google', 'https://tagmanager.google.com/', ['tagmanager', 'googletagmanager', 'gtm'], ['tagmanager.google.com']),
  s('Google Business Profile', 'Google', 'https://business.google.com/', ['googlemybusiness', 'googlebusinessprofile', 'gmb', 'gbp'], ['business.google.com']),
  s('Semrush', 'Analytics & SEO', 'https://www.semrush.com/', ['semrush'], ['semrush.com']),
  s('Ahrefs', 'Analytics & SEO', 'https://app.ahrefs.com/', ['ahrefs'], ['ahrefs.com']),
  s('Moz', 'Analytics & SEO', 'https://moz.com/login', ['moz'], ['moz.com']),
  s('Ubersuggest', 'Analytics & SEO', 'https://app.neilpatel.com/', ['ubersuggest'], ['neilpatel.com']),
  s('Mixpanel', 'Analytics & SEO', 'https://mixpanel.com/login/', ['mixpanel'], ['mixpanel.com']),
  s('Amplitude', 'Analytics & SEO', 'https://analytics.amplitude.com/', ['amplitude'], ['amplitude.com']),
  s('Hotjar', 'Analytics & SEO', 'https://insights.hotjar.com/', ['hotjar'], ['hotjar.com']),
  s('Microsoft Clarity', 'Analytics & SEO', 'https://clarity.microsoft.com/', ['msclarity'], ['clarity.microsoft.com']),
  s('PostHog', 'Analytics & SEO', 'https://app.posthog.com/', ['posthog'], ['posthog.com']),
  s('Segment', 'Analytics & SEO', 'https://app.segment.com/', [], ['segment.com', 'segment.io']),
  s('Plausible', 'Analytics & SEO', 'https://plausible.io/login', ['plausible'], ['plausible.io']),

  // Auth & identity
  s('Auth0', 'Auth & identity', 'https://manage.auth0.com/', ['auth0'], ['auth0.com']),
  s('Okta', 'Auth & identity', 'https://login.okta.com/', ['okta'], ['okta.com', 'oktapreview.com']),
  s('Clerk', 'Auth & identity', 'https://dashboard.clerk.com/', ['clerk'], ['clerk.com', 'clerk.dev', 'clerk.accounts.dev']),
  s('Google reCAPTCHA', 'Google', 'https://www.google.com/recaptcha/admin', ['recaptcha', 'googlerecaptcha'], []),
  s('hCaptcha', 'Auth & identity', 'https://dashboard.hcaptcha.com/', ['hcaptcha'], ['hcaptcha.com']),
  s('Cloudflare Turnstile', 'Auth & identity', 'https://dash.cloudflare.com/?to=/:account/turnstile', ['turnstile'], []),
  s('1Password', 'Auth & identity', 'https://my.1password.com/', ['1password', 'onepassword'], ['1password.com']),
  s('LastPass', 'Auth & identity', 'https://lastpass.com/', ['lastpass'], ['lastpass.com']),
  s('Bitwarden', 'Auth & identity', 'https://vault.bitwarden.com/', ['bitwarden'], ['bitwarden.com']),

  // Maps & location
  s('Google Maps Platform', 'Google', 'https://console.cloud.google.com/google/maps-apis', ['googlemaps', 'mapsapi', 'placesapi'], ['maps.googleapis.com']),
  s('Mapbox', 'Maps & location', 'https://account.mapbox.com/', ['mapbox'], ['mapbox.com']),
  s('HERE', 'Maps & location', 'https://platform.here.com/', ['heremaps'], ['here.com']),
  s('MapmyIndia', 'Maps & location', 'https://apis.mappls.com/console/', ['mapmyindia', 'mappls'], ['mappls.com', 'mapmyindia.com']),

  // Logistics (India)
  s('Shiprocket', 'Logistics', 'https://app.shiprocket.in/', ['shiprocket'], ['shiprocket.in']),
  s('Delhivery', 'Logistics', 'https://one.delhivery.com/', ['delhivery'], ['delhivery.com']),
  s('Blue Dart', 'Logistics', 'https://www.bluedart.com/', ['bluedart'], ['bluedart.com']),
  s('Shipway', 'Logistics', 'https://app.shipway.com/', ['shipway'], ['shipway.com']),
  s('Porter', 'Logistics', 'https://porter.in/', [], ['porter.in']),

  // Finance & accounting
  s('Tally', 'Finance & accounting', 'https://tallysolutions.com/', ['tally', 'tallyprime'], ['tallysolutions.com']),
  s('QuickBooks', 'Finance & accounting', 'https://accounts.intuit.com/', ['quickbooks', 'intuit'], ['intuit.com', 'quickbooks.com']),
  s('Xero', 'Finance & accounting', 'https://login.xero.com/', ['xero'], ['xero.com']),
  s('Zoho Books', 'Finance & accounting', 'https://books.zoho.com/', ['zohobooks'], ['books.zoho.com']),
  s('GST Portal', 'Finance & accounting', 'https://services.gst.gov.in/', ['gst', 'gstportal', 'gstin'], ['gst.gov.in']),
  s('Income Tax Portal', 'Finance & accounting', 'https://www.incometax.gov.in/', ['incometax', 'itr', 'efiling'], ['incometax.gov.in']),
  s('Zerodha', 'Finance & accounting', 'https://kite.zerodha.com/', ['zerodha'], ['zerodha.com']),
  s('ClearTax', 'Finance & accounting', 'https://app.cleartax.in/', ['cleartax'], ['cleartax.in']),

  // Storage & media
  s('ImageKit', 'Storage & media', 'https://imagekit.io/dashboard', ['imagekit'], ['imagekit.io']),
  s('Cloudinary', 'Storage & media', 'https://console.cloudinary.com/', ['cloudinary'], ['cloudinary.com']),
  s('Backblaze B2', 'Storage & media', 'https://secure.backblaze.com/', ['backblaze'], ['backblaze.com', 'backblazeb2.com']),
  s('Wasabi', 'Storage & media', 'https://console.wasabisys.com/', ['wasabi'], ['wasabisys.com']),
  s('Bunny.net', 'Storage & media', 'https://dash.bunny.net/', ['bunny', 'bunnycdn', 'bunnynet'], ['bunny.net', 'b-cdn.net']),
  s('Mux', 'Storage & media', 'https://dashboard.mux.com/', ['mux'], ['mux.com']),
  s('Vimeo', 'Storage & media', 'https://vimeo.com/log_in', ['vimeo'], ['vimeo.com']),
  s('Contentful', 'Storage & media', 'https://app.contentful.com/', ['contentful'], ['contentful.com']),
  s('Sanity', 'Storage & media', 'https://www.sanity.io/manage', ['sanity'], ['sanity.io']),
  s('Strapi', 'Storage & media', '', ['strapi'], ['strapi.io']),
  s('Ghost', 'Websites & CMS', 'https://ghost.org/', [], ['ghost.io', 'ghost.org']),

  // Microsoft & Google accounts
  s('Microsoft 365', 'Microsoft', 'https://login.microsoftonline.com/', ['microsoft', 'microsoft365', 'office365', 'o365', 'outlook', 'hotmail', 'msteams', 'sharepoint', 'onedrive', 'entra'], ['microsoft.com', 'office.com', 'outlook.com', 'microsoftonline.com', 'live.com', 'sharepoint.com']),
  s('Google Workspace', 'Google', 'https://accounts.google.com/', ['google', 'gmail', 'gsuite', 'googleworkspace', 'googledrive', 'gdrive'], ['google.com', 'gmail.com', 'accounts.google.com']),
  s('Apple ID', 'Other', 'https://appleid.apple.com/', ['apple', 'appleid', 'icloud'], ['apple.com', 'icloud.com']),
];

// --- matching -------------------------------------------------------------

const BY_ALIAS = new Map<string, Service>();
for (const svc of SERVICES) for (const a of svc.aliases) if (!BY_ALIAS.has(a)) BY_ALIAS.set(a, svc);
const PREFIX_ALIASES = [...BY_ALIAS.keys()].filter((a) => a.length >= 6).sort((a, b) => b.length - a.length);
const DOMAINS = SERVICES.flatMap((svc) => svc.domains.map((d) => [d, svc] as const)).sort((a, b) => b[0].length - a[0].length);

/** Service named in free text ("Razorpay key secret", "Google Ads - main"); most specific match wins. */
export function serviceFromText(text: string): Service | null {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  let best: { svc: Service; len: number; at: number } | null = null;
  const consider = (svc: Service, len: number, at: number) => {
    if (!best || len > best.len || (len === best.len && at < best.at)) best = { svc, len, at };
  };
  for (let i = 0; i < words.length; i++) {
    let joined = '';
    for (let j = i; j < Math.min(words.length, i + 4); j++) {
      joined += words[j];
      const svc = BY_ALIAS.get(joined);
      if (svc) consider(svc, joined.length, i);
    }
    // Long aliases may start a word: "razorpaytest", "githubactions".
    const prefix = PREFIX_ALIASES.find((a) => words[i].startsWith(a) && words[i] !== a);
    if (prefix) consider(BY_ALIAS.get(prefix)!, prefix.length, i);
  }
  return (best as { svc: Service } | null)?.svc ?? null;
}

/** Service owning a host ("api.razorpay.com", "db.abcd.supabase.co"). */
export function serviceFromHost(host: string): Service | null {
  const h = host.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  if (!h) return null;
  return DOMAINS.find(([d]) => h === d || h.endsWith(`.${d}`))?.[1] ?? null;
}

/** Hosts mentioned in text: URLs, connection strings, bare domains. */
export function hostsIn(text: string): string[] {
  const hosts = new Set<string>();
  for (const m of text.matchAll(/(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^\s/@:]+(?::[^\s/@]*)?@)?((?:[a-z0-9-]+\.)+[a-z]{2,})/gi)) hosts.add(m[1].toLowerCase());
  return [...hosts];
}

export const serviceByName = (name: string) => SERVICES.find((svc) => svc.name === name) ?? null;
