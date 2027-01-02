import React from "react";

const Contact = () => {
	return (
		<div className='workspace-page'>
			<div className='site-container workspace-narrow'>
				<header className='workspace-header'>
					<div className='section-eyebrow'>Contact</div>
					<h1 className='workspace-title'>Get in touch</h1>
					<p className='workspace-subtitle'>
						Have a question about your account, billing, or partnerships? Reach
						out to our team directly.
					</p>
				</header>

				<div className='contact-cards-grid'>
					<section className='contact-person-card'>
						<span className='contact-person-role'>Founder &amp; CEO</span>
						<h2 className='contact-person-name'>Weslen Lakins</h2>
						<p className='contact-person-email'>
							<a href='mailto:weslen.lakins@aiapplicationassistant.com'>
								weslen.lakins@aiapplicationassistant.com
							</a>
						</p>
					</section>

					<section className='contact-person-card'>
						<span className='contact-person-role'>Support</span>
						<h2 className='contact-person-name'>Tammy Lakins</h2>
						<p className='contact-person-email'>
							<a href='mailto:tammy.lakins@aiapplicationassistant.com'>
								tammy.lakins@aiapplicationassistant.com
							</a>
						</p>
					</section>
				</div>
			</div>
		</div>
	);
};

export default Contact;
