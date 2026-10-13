import React from 'react';
import { ReactLenis } from 'lenis/react';
import { Navigation } from './marketing/Navigation';
import { Hero } from './marketing/Hero';
import { PasswordDisintegration } from './marketing/PasswordDisintegration';
import { EncryptionJourney } from './marketing/EncryptionJourney';
import { OneKey } from './marketing/OneKey';
import { SecureSharing } from './marketing/SecureSharing';
import { Mathematics } from './marketing/Mathematics';
import { ProductReveal } from './marketing/ProductReveal';
import { Features, Trust } from './marketing/TrustAndFeatures';
import { Pricing, FAQ, FinalCTA, Footer } from './marketing/PricingAndFAQ';

export default function Landing() {
  return (
    <ReactLenis root>
      <div className="bg-[#050506] min-h-screen text-[#F2EEE5] font-sans selection:bg-[#7B61FF]/30 overflow-x-hidden">
        <Navigation />
        
        <main>
          {/* 01 */}
          <Hero />
          
          {/* 02 */}
          <PasswordDisintegration />
          
          {/* 03 */}
          <EncryptionJourney />
          
          {/* 04 */}
          <OneKey />
          
          {/* 05 */}
          <SecureSharing />
          
          {/* 06 */}
          <Mathematics />
          
          {/* 07 */}
          <ProductReveal />
          
          {/* 08 & 09 */}
          <Features />
          <Trust />
          
          {/* 10, 11, 12, 13 */}
          <Pricing />
          <FAQ />
          <FinalCTA />
          <Footer />
        </main>
      </div>
    </ReactLenis>
  );
}
