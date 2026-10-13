import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

export function Navigation() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-700 border-b border-transparent ${
      scrolled ? 'bg-[#050506]/90 backdrop-blur-md border-white/5 py-5' : 'bg-transparent py-8 md:py-12'
    }`}>
      <div className="max-w-[90rem] mx-auto px-6 md:px-12 flex items-center justify-between">
        <Link to="/" className="text-white font-sans tracking-[0.25em] text-[10px] font-semibold uppercase flex items-center gap-2">
          VaultGuru
        </Link>
        
        <div className="hidden md:flex items-center gap-12">
          <a href="#features" className="text-[10px] uppercase tracking-[0.2em] text-[#96939A] hover:text-[#F2EEE5] transition-colors font-medium">Features</a>
          <a href="#security" className="text-[10px] uppercase tracking-[0.2em] text-[#96939A] hover:text-[#F2EEE5] transition-colors font-medium">Security</a>
          <a href="#pricing" className="text-[10px] uppercase tracking-[0.2em] text-[#96939A] hover:text-[#F2EEE5] transition-colors font-medium">Pricing</a>
        </div>

        <div className="flex items-center gap-8">
          <Link to="/login" className="hidden md:block text-[10px] uppercase tracking-[0.2em] text-[#96939A] hover:text-[#F2EEE5] transition-colors font-medium">Sign In</Link>
          <Link to="/login" className="px-7 py-3 rounded-full bg-[#F2EEE5] text-[#050506] font-medium text-[10px] uppercase tracking-[0.2em] hover:bg-white transition-colors">
            Get Started
          </Link>
        </div>
      </div>
    </nav>
  );
}
