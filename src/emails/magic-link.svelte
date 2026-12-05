<script lang="ts">
	import {
		Body,
		Button,
		Container,
		Head,
		Heading,
		Html,
		Preview,
		Text
	} from '@svelte-plugin/email';

	let {
		action = 'Deschide Solivra',
		body = 'Acest link de exemplu expiră în 10 minute.',
		locale = 'ro',
		subject = 'Autentificare în Solivra',
		url = 'https://example.com/preview'
	}: { action?: string; body?: string; locale?: string; subject?: string; url?: string } = $props();
</script>

<Html lang={locale}>
	<Head />
	<Body style="background:#f4f4eb;color:#172d26;font-family:Arial,sans-serif">
		<Preview children={subject} />
		<Container style="max-width:560px;padding:32px;background:#fff">
			<Heading as="h1">{subject}</Heading>
			<Text>{body}</Text>
			<Button href={url} style="padding:12px 20px;background:#174d3c;color:#fff;border-radius:6px">
				{action}
			</Button>
		</Container>
	</Body>
</Html>
