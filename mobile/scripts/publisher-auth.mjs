export function publisherHeaders(secret) {
 if (secret?.startsWith('sb_secret_')) return { apikey: secret };
 if (secret?.startsWith('eyJ')) return { apikey: secret, Authorization: `Bearer ${secret}` };
 throw Error('A Supabase secret or legacy service-role key is required; publishable keys cannot publish updates');
}
