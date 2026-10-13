import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const steps = ['PLAINTEXT', 'ENCRYPTING', 'CIPHERTEXT', 'COMPLETE'];

export function PasswordDisintegration() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLHeadingElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!sectionRef.current || !textRef.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      // Need a high DPI canvas for crisp rendering
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    };
    window.addEventListener('resize', resize);
    resize(); // Initial sizing depends on CSS, wait a tick if needed, but doing it now is okay.

    const states = [
      "YourPassword123!",
      "YourPass••••••",
      "••••••••••••••••",
      "A7F3 9C82 D10E",
      "ENCRYPTED"
    ];

    let particles: any[] = [];
    let currentProgress = 0;

    // Technical grid / bg rendering
    const render = () => {
      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      
      // Draw subtle grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let x = 0; x < rect.width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, rect.height);
        ctx.stroke();
      }
      for (let y = 0; y < rect.height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(rect.width, y);
        ctx.stroke();
      }

      // Draw faint floating hex strings in background if progress > 0.2
      if (currentProgress > 0.2) {
        ctx.fillStyle = `rgba(123, 97, 255, ${Math.min((currentProgress - 0.2) * 0.5, 0.15)})`;
        ctx.font = '10px monospace';
        ctx.fillText('4F 2A 99 B1', rect.width * 0.8, rect.height * 0.3);
        ctx.fillText('C7 33 E2 10', rect.width * 0.75, rect.height * 0.6);
        ctx.fillText('9A FF 00 22', rect.width * 0.2, rect.height * 0.7);
        ctx.fillText('D5 11 44 88', rect.width * 0.3, rect.height * 0.2);
      }

      // Manage particles based on progress (the dissolve effect)
      // We spawn particles when passing from state 0 -> 1 -> 2
      const center = { x: rect.width / 2, y: rect.height / 2 };
      
      if (currentProgress > 0.1 && currentProgress < 0.8) {
        // Less particles on mobile
        const isMobile = window.innerWidth < 768;
        const spawnChance = isMobile ? 0.2 : 0.6;
        
        if (Math.random() < spawnChance) {
          particles.push({
            x: center.x + (Math.random() * 200 - 100),
            y: center.y + (Math.random() * 100 - 50),
            vx: (Math.random() * 4 + 1) * (Math.random() > 0.5 ? 1 : -1),
            vy: (Math.random() - 0.5) * 3,
            life: 1.0,
            char: Math.random() > 0.5 ? '1' : '0'
          });
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        
        // Add a slight pull to the right on desktop, up on mobile
        if (window.innerWidth >= 768) {
            p.vx += 0.05;
        } else {
            p.vy -= 0.05;
        }
        
        p.life -= 0.015;
        
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        
        ctx.fillStyle = `rgba(123, 97, 255, ${p.life})`;
        ctx.font = '14px monospace';
        ctx.fillText(p.char, p.x, p.y);
        
        if (Math.random() > 0.95) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${p.life * 0.8})`;
          ctx.fill();
        }
      }
      
      requestAnimationFrame(render);
    };
    
    // Start loop and ensure canvas is sized immediately
    setTimeout(() => {
        resize();
        render();
    }, 100);

    const st = ScrollTrigger.create({
      trigger: sectionRef.current,
      start: 'top top',
      end: '+=400%',
      pin: true,
      scrub: 1,
      onUpdate: (self) => {
        currentProgress = self.progress;
        setProgress(currentProgress);
        
        // 5 states: 0, 1, 2, 3, 4
        let stateIndex = Math.floor(currentProgress * 5);
        if (stateIndex > 4) stateIndex = 4;
        
        // Map to 4 steps for the progress bar (0, 1, 2, 3)
        let step = Math.floor(currentProgress * 4);
        if (step > 3) step = 3;
        setActiveStep(step);
        
        if (textRef.current) {
          textRef.current.innerText = states[stateIndex];
          
          if (stateIndex === 4) {
            textRef.current.style.color = '#7B61FF';
            textRef.current.style.textShadow = '0 0 40px rgba(123,97,255,0.6)';
            textRef.current.style.letterSpacing = '0.1em';
            textRef.current.style.fontFamily = 'monospace';
          } else if (stateIndex === 3) {
            textRef.current.style.color = '#96939A';
            textRef.current.style.textShadow = 'none';
            textRef.current.style.letterSpacing = '0.2em';
            textRef.current.style.fontFamily = 'monospace';
          } else {
            textRef.current.style.color = '#F2EEE5';
            textRef.current.style.textShadow = 'none';
            textRef.current.style.letterSpacing = 'normal';
            textRef.current.style.fontFamily = 'serif';
          }
        }
      }
    });

    return () => {
      st.kill();
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <section ref={sectionRef} className="relative h-screen bg-[#050506] overflow-hidden">
      {/* Background Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 z-0 pointer-events-none w-full h-full" />
      
      {/* Subtle radial glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[60vw] h-[60vw] bg-[#7B61FF]/10 rounded-full blur-[150px] pointer-events-none z-0 opacity-50" />

      <div className="w-full h-full max-w-[1600px] mx-auto px-6 md:px-16 py-12 md:py-20 flex flex-col md:flex-row relative z-10">
        
        {/* Desktop Left Column / Mobile Top (Static Context) */}
        <div className="w-full md:w-[40%] flex flex-col justify-between mb-8 md:mb-0 relative z-20">
          <div>
            <div className="text-[#96939A] text-[9px] uppercase tracking-[0.3em] mb-6 md:mb-12 font-sans font-medium flex items-center gap-4">
              <span className="text-[#F2EEE5]">SECTION 02</span>
              <div className="w-4 h-[1px] bg-[#96939A]/50" />
              <span>PASSWORD TRANSFORMATION</span>
            </div>
            
            <h2 className="text-4xl md:text-5xl lg:text-[4rem] font-serif text-[#F2EEE5] leading-[1.1] tracking-tight mb-6 md:mb-8">
              From something <br className="hidden lg:block" />
              you know <br className="hidden lg:block" />
              to something <br className="hidden lg:block" />
              <span className="italic">no one can see.</span>
            </h2>
            
            <p className="text-[#96939A] text-sm md:text-base font-light max-w-[280px] leading-relaxed">
              Your password is encrypted locally before it leaves your device.
            </p>
          </div>
          
          <div className="hidden md:block">
            <div className="text-[3rem] font-serif text-[#F2EEE5]/20 leading-none mb-2">02</div>
            <div className="text-[#F2EEE5] text-[9px] uppercase tracking-[0.2em] font-medium">LOCAL ENCRYPTION</div>
            <div className="w-8 h-[1px] bg-[#7B61FF] mt-3" />
          </div>
        </div>

        {/* Right Column / Mobile Bottom (The Transformation Area) */}
        <div className="w-full md:w-[60%] flex flex-col justify-center md:justify-center relative h-[60vh] md:h-full">
          
          {/* Top Labels (Hidden on mobile for space, visible on Desktop) */}
          <div className="hidden md:flex justify-between w-full absolute top-12 left-0 right-0 z-20 px-12">
            <div className="text-center transition-opacity duration-500" style={{ opacity: progress < 0.25 ? 1 : 0.2 }}>
              <div className="text-[#F2EEE5] text-[10px] uppercase tracking-[0.2em] mb-2 font-medium">YOUR DEVICE</div>
              <div className="text-[#96939A] text-[10px] max-w-[120px] mx-auto leading-relaxed font-light">Plain text password lives only on your device.</div>
            </div>
            
            <div className="text-center transition-opacity duration-500" style={{ opacity: progress >= 0.25 && progress < 0.75 ? 1 : 0.2 }}>
              <div className="text-[#F2EEE5] text-[10px] uppercase tracking-[0.2em] mb-2 font-medium">LOCAL ENCRYPTION<br/><span className="text-[#7B61FF]">AES-256</span></div>
              <div className="text-[#96939A] text-[10px] max-w-[160px] mx-auto leading-relaxed font-light">Your password is transformed using industry-leading encryption.</div>
            </div>

            <div className="text-center transition-opacity duration-500" style={{ opacity: progress >= 0.75 ? 1 : 0.2 }}>
              <div className="text-[#F2EEE5] text-[10px] uppercase tracking-[0.2em] mb-2 font-medium">ENCRYPTED DATA</div>
              <div className="text-[#96939A] text-[10px] max-w-[120px] mx-auto leading-relaxed font-light">Only encrypted data leaves your device.</div>
            </div>
          </div>

          {/* Central Animated Text Container */}
          <div className="flex-1 flex items-center justify-center relative w-full">
            <h3 
              ref={textRef}
              className="text-3xl sm:text-4xl md:text-5xl lg:text-[4.5rem] font-serif text-[#F2EEE5] transition-all duration-300 whitespace-nowrap z-20 text-center px-4"
            >
              YourPassword123!
            </h3>
            
            {/* Ambient visual decorations around the text */}
            <div className="absolute border border-white/5 w-[120%] h-[120px] md:h-[180px] top-1/2 -translate-y-1/2 rounded-sm pointer-events-none z-10 flex justify-between items-start p-2">
              <span className="text-white/20 text-[8px] font-mono">MS-08.odB</span>
              <span className="text-white/20 text-[8px] font-mono">-42.00:21.11</span>
            </div>
          </div>

          {/* Bottom Progress Indicator */}
          <div className="w-full absolute bottom-8 md:bottom-20 left-0 right-0 z-20 md:px-12">
            <div className="relative w-full">
              {/* Lines */}
              <div className="h-[1px] bg-white/10 absolute left-0 right-0 top-1/2 -translate-y-1/2" />
              <div 
                className="h-[1px] bg-[#7B61FF] absolute left-0 top-1/2 -translate-y-1/2 transition-all duration-100" 
                style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }} 
              />
              
              {/* Nodes */}
              <div className="flex justify-between relative z-10">
                {steps.map((step, idx) => {
                  const isActive = activeStep >= idx;
                  const isCurrent = activeStep === idx;
                  return (
                    <div key={step} className="flex flex-col items-center gap-3">
                      <div className="absolute -top-6 text-[8px] md:text-[9px] uppercase tracking-[0.2em] font-sans whitespace-nowrap transition-colors duration-300" style={{ color: isActive ? '#F2EEE5' : '#96939A' }}>
                        {step}
                      </div>
                      <div 
                        className={`w-3 h-3 rounded-full border-[1.5px] transition-all duration-300 bg-[#050506] flex items-center justify-center`}
                        style={{ borderColor: isActive ? '#7B61FF' : 'rgba(255,255,255,0.2)' }}
                      >
                        {isActive && (
                          <div className="w-1 h-1 rounded-full bg-[#7B61FF]" />
                        )}
                        {isCurrent && (
                          <div className="absolute w-6 h-6 rounded-full border border-[#7B61FF]/30 animate-ping" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="text-center mt-8 hidden md:block text-white/30 text-[9px] uppercase tracking-[0.3em] font-sans">
              Scroll to see the transformation
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
