import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, UserPlus, Key, Trash2, CheckCircle, AlertCircle, ScanLine, Copy, Loader2, Eye, EyeOff, Lock } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { importPublicKey, encryptWithPublicKey, decryptWithPrivateKey, exportPrivateKey, generateRsaKeyPair, exportPublicKey, hybridEncryptWithPublicKey, hybridDecryptWithPrivateKey } from '../lib/crypto';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';

interface Member {
  id: string; // user_id
  email: string;
  role: string;
  status: string;
  joined: string;
  public_key: string | null;
}

export default function AdminPanel() {
  const { session, user, privateKey } = useAuth();
  const [activeTab, setActiveTab] = useState<'members' | 'security' | 'audit'>('members');
  const [members, setMembers] = useState<Member[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [myRole, setMyRole] = useState<string | null>(null);
  const [myWrappedOrgKey, setMyWrappedOrgKey] = useState<string | null>(null);
  const [aal, setAal] = useState<string>('aal1');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Create Org State
  const [newOrgName, setNewOrgName] = useState('');
  const [isCreatingOrg, setIsCreatingOrg] = useState(false);

  const [showPromoteModal, setShowPromoteModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<Member | null>(null);
  
  // Setup 2FA State
  const [show2FAModal, setShow2FAModal] = useState(false);
  const [setupStep, setSetupStep] = useState<'qr' | 'verify' | 'success'>('qr');
  const [factorId, setFactorId] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [setupLoading, setSetupLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  
  // TOTP Verification State
  const [verificationStep, setVerificationStep] = useState<'confirm' | 'otp' | 'processing' | 'success'>('confirm');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);

  useEffect(() => {
    if (!user) return;
    
    // Check MFA status
    const currentAal = session?.user?.factors?.length ? (session.user.factors.some(f => f.status === 'verified') ? 'aal2' : 'aal1') : 'aal1';
    // Actually the session object has an AAL claim, or we can check supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      setAal(data?.currentLevel || 'aal1');
    });

    fetchOrganizationData();
  }, [user, session]);

  const fetchOrganizationData = async () => {
    if (!user) return;
    setLoadingMembers(true);
    
    try {
      // Get the user's org membership
      const { data: myMember, error: myMemberErr } = await supabase
        .from('org_members')
        .select('org_id, role, wrapped_org_key')
        .eq('user_id', user.id)
        .single();
        
      if (myMemberErr) {
        if (myMemberErr.code === 'PGRST116') {
          setOrgId(null);
          setLoadingMembers(false);
          return;
        }
        throw myMemberErr;
      }
      if (!myMember) return;
      
      setOrgId(myMember.org_id);
      setMyRole(myMember.role);
      setMyWrappedOrgKey(myMember.wrapped_org_key);
      
      // Get all members of this org
      const { data: orgMembers, error: orgMembersErr } = await supabase
        .from('org_members')
        .select('user_id, role, created_at')
        .eq('org_id', myMember.org_id);
        
      if (orgMembersErr) throw orgMembersErr;
      
      if (orgMembers && orgMembers.length > 0) {
        const userIds = orgMembers.map((m: any) => m.user_id);
        
        // Fetch public keys and emails from profiles table
        const { data: profiles, error: profilesErr } = await supabase
          .from('profiles')
          .select('id, email, public_key')
          .in('id', userIds);
          
        if (profilesErr) throw profilesErr;
        
        const combinedMembers = orgMembers.map((m: any) => {
          const profile = profiles?.find((p: any) => p.id === m.user_id);
          return {
            id: m.user_id,
            email: profile?.email || 'Unknown',
            role: m.role,
            status: 'active',
            joined: new Date(m.created_at).toISOString().split('T')[0],
            public_key: profile?.public_key || null
          };
        });
        
        setMembers(combinedMembers);
      }
    } catch (err: any) {
      console.error("Error fetching org data:", err);
      toast.error("Failed to load organization data");
    } finally {
      setLoadingMembers(false);
    }
  };

  const fetchAuditLogs = async () => {
    if (!orgId || myRole !== 'superadmin') return;
    try {
      const { data, error } = await supabase
        .from('organization_audit_logs')
        .select('*')
        .eq('org_id', orgId)
        .order('created_at', { ascending: false });
        
      if (error) throw error;
      setAuditLogs(data || []);
    } catch (err) {
      console.error("Failed to fetch audit logs", err);
    }
  };

  useEffect(() => {
    if (activeTab === 'audit') fetchAuditLogs();
  }, [activeTab, orgId]);

  const handlePromoteClick = (member: Member) => {
    if (member.role === 'superadmin') return toast.error("User is already a superadmin");
    if (!member.public_key) return toast.error("User has no public key. They must log in first.");
    
    setSelectedUser(member);
    setShowPromoteModal(true);
    setVerificationStep('confirm');
    setOtp(['', '', '', '', '', '']);
  };

  const handleOtpChange = (index: number, value: string) => {
    if (value.length > 1) value = value[0];
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    if (value && index < 5) {
      document.getElementById(`otp-${index + 1}`)?.focus();
    }
  };

  // ----- TOTP SETUP FLOW -----
  const startTotpSetup = async () => {
    setErrorMsg('');
    setShow2FAModal(true);
    setSetupStep('qr');
    setSetupLoading(true);
    try {
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
      if (error) throw error;
      setFactorId(data.id);
      if (data.totp.uri) setQrCodeUrl(data.totp.uri);
      setTotpSecret(data.totp.secret || 'HIDDEN');
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to start 2FA setup.");
    } finally {
      setSetupLoading(false);
    }
  };

  const verifyTotpSetup = async () => {
    setErrorMsg('');
    setSetupLoading(true);
    const code = otp.join('');
    try {
      const challenge = await supabase.auth.mfa.challenge({ factorId });
      if (challenge.error) throw challenge.error;
      const verify = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.data.id,
        code
      });
      if (verify.error) throw verify.error;
      
      setSetupStep('success');
      setAal('aal2'); // Update local state
    } catch (err: any) {
      setErrorMsg(err.message || "Verification failed.");
    } finally {
      setSetupLoading(false);
    }
  };

  // ----- PROMOTION FLOW -----
  const executePromotion = async () => {
    if (!privateKey) {
      return toast.error("Unlock your vault first: open the main app, enter your master password, then come back.");
    }
    if (!selectedUser || !orgId || !myWrappedOrgKey) {
      return toast.error("Missing organization key material. Reload the page and try again.");
    }
    
    setErrorMsg('');
    setVerificationStep('processing');
    const code = otp.join('');

    try {
      // 1. Verify TOTP Challenge if AAL1
      if (aal !== 'aal2') {
        const factors = await supabase.auth.mfa.listFactors();
        const totpFactor = factors.data?.totp[0];
        if (!totpFactor) throw new Error("No TOTP factor found. Please set up 2FA first.");
        
        const challenge = await supabase.auth.mfa.challenge({ factorId: totpFactor.id });
        if (challenge.error) throw challenge.error;
        
        const verify = await supabase.auth.mfa.verify({
          factorId: totpFactor.id,
          challengeId: challenge.data.id,
          code
        });
        if (verify.error) throw verify.error;
      }
      
      // 2. Cryptographic Handoff
      // Decrypt the org private key with my private key
      const orgPrivateKeyStr = await hybridDecryptWithPrivateKey(privateKey, myWrappedOrgKey);
      
      // Import target user's public key
      if (!selectedUser.public_key) throw new Error("Target user missing public key");
      const targetPublicKey = await importPublicKey(selectedUser.public_key);
      
      // Re-wrap the org private key for the target user
      const targetWrappedOrgKey = await hybridEncryptWithPublicKey(targetPublicKey, orgPrivateKeyStr);
      
      // 3. Atomic Promotion via RPC
      const { error: rpcError } = await supabase.rpc('promote_to_superadmin', {
        p_org_id: orgId,
        p_target_user_id: selectedUser.id,
        p_wrapped_org_key: targetWrappedOrgKey
      });
      
      if (rpcError) throw rpcError;
      
      // Success!
      setVerificationStep('success');
      fetchOrganizationData(); // Refresh list
      
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Promotion failed.");
      setVerificationStep('otp'); // Go back to OTP input
    }
  };
  
  const executeDemotion = async (member: Member) => {
    if (member.role !== 'superadmin') return;
    
    const confirm = window.confirm(`Are you sure you want to demote ${member.email}? This will revoke their superadmin rights, though any previously obtained cryptographic material cannot be erased.`);
    if (!confirm) return;
    
    try {
      const { error } = await supabase.rpc('demote_superadmin', {
        p_org_id: orgId,
        p_target_user_id: member.id
      });
      
      if (error) throw error;
      toast.success(`${member.email} has been demoted to Admin.`);
      fetchOrganizationData();
    } catch (err: any) {
      toast.error(err.message || "Demotion failed.");
    }
  };

  // --- ADMIN LOGIN GATE ---
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password: loginPassword });
      if (error) {
        if (error.message.toLowerCase().includes('invalid login credentials')) {
          throw new Error("Invalid credentials. Access denied.");
        }
        throw error;
      }
    } catch (err: any) {
      setLoginError(err.message);
      setLoginLoading(false);
    }
  };

  const handleAdminGoogleLogin = async () => {
    setLoginLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google' });
      if (error) throw error;
    } catch (err: any) {
      setLoginError(err.message || 'Failed to sign in with Google');
      setLoginLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#050506] flex text-[#F2EEE5] font-sans relative z-10 overflow-hidden selection:bg-white/20">
        {/* Background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[60vw] h-[60vw] max-w-[600px] max-h-[600px] bg-[#7B61FF]/5 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-[30vw] h-[30vw] bg-red-500/3 rounded-full blur-[100px] pointer-events-none" />

        <div className="w-full max-w-[1400px] mx-auto flex flex-col md:flex-row relative z-10 p-6 md:p-12 min-h-screen items-center">
          
          {/* Left Side — Security Brand Panel */}
          <div className="hidden md:flex flex-col justify-between w-1/2 h-[80vh] pr-12">
            <div>
              <Link to="/welcome" className="text-xl font-bold tracking-widest text-[#F2EEE5] uppercase no-underline hover:text-[#7B61FF] transition-colors">
                VaultGuru
              </Link>
            </div>
            
            <div>
              <span className="text-[#7B61FF] text-[10px] font-semibold tracking-[0.3em] uppercase block mb-6">
                Organization Security Console
              </span>
              <h1 className="text-6xl xl:text-7xl font-serif leading-[1.05] tracking-tight text-[#F2EEE5] mb-6">
                Administrative<br />
                access only.
              </h1>
              <p className="text-[#96939A] text-lg font-light max-w-md">
                This portal requires elevated credentials. Superadmin operations are gated behind MFA and cryptographic verification.
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-[#7B61FF]" />
                <p className="text-[#96939A] text-[11px] uppercase tracking-widest m-0">
                  Zero-knowledge architecture
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                <p className="text-[#96939A] text-[11px] uppercase tracking-widest m-0">
                  AAL2 step-up authentication required
                </p>
              </div>
            </div>
          </div>

          {/* Right Side — Login Card */}
          <div className="w-full md:w-1/2 flex flex-col justify-center items-center md:items-end min-h-full">
            
            {/* Mobile Header */}
            <div className="md:hidden w-full max-w-[420px] mb-10 flex justify-between items-center">
              <Link to="/welcome" className="text-lg font-bold tracking-widest text-[#F2EEE5] uppercase no-underline">
                VaultGuru
              </Link>
              <span className="text-[10px] text-[#7B61FF] uppercase tracking-widest">Admin</span>
            </div>

            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="w-full max-w-[420px] bg-[#0A0A0C] border border-white/5 rounded-2xl p-8 lg:p-10 shadow-[0_20px_40px_rgba(0,0,0,0.4)]"
            >
              <div className="text-center mb-8">
                <div className="w-14 h-14 rounded-full bg-[#7B61FF]/10 flex items-center justify-center mx-auto mb-5">
                  <Lock className="text-[#7B61FF]" size={24} />
                </div>
                <h2 className="text-2xl font-serif text-[#F2EEE5] mb-2">Admin Console</h2>
                <p className="text-[#96939A] text-sm font-light">Authenticate to access the Superadmin Console.</p>
              </div>

              <button 
                onClick={handleAdminGoogleLogin}
                disabled={loginLoading}
                className="w-full py-3.5 bg-white text-black rounded-xl border-none cursor-pointer text-sm font-semibold hover:bg-gray-100 transition-transform active:scale-[0.98] flex justify-center items-center gap-3 mb-6"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
                Continue with Google
              </button>

              <div className="flex items-center my-6">
                <div className="flex-1 border-t border-white/5"></div>
                <span className="px-4 text-[#96939A] text-[9px] uppercase tracking-[0.2em]">or continue with email</span>
                <div className="flex-1 border-t border-white/5"></div>
              </div>

              {loginError && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mb-6 overflow-hidden">
                  <div className="p-3 border border-red-500/20 text-[#F2EEE5] bg-red-500/10 text-xs rounded-lg flex items-start gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1 shrink-0" />
                    {loginError}
                  </div>
                </motion.div>
              )}

              <form onSubmit={handleAdminLogin} className="space-y-5">
                <div className="space-y-2">
                  <label className="text-[11px] text-[#96939A] ml-1 block">Email address</label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full bg-[#111114] border border-white/10 rounded-xl px-4 py-3 text-[#F2EEE5] placeholder-white/20 focus:outline-none focus:border-[#7B61FF]/50 focus:ring-1 focus:ring-[#7B61FF]/50 transition-all text-sm"
                    placeholder="admin@company.com"
                  />
                </div>

                <div className="space-y-2 relative">
                  <label className="text-[11px] text-[#96939A] ml-1 block">Master password</label>
                  <input
                    type={showLoginPassword ? "text" : "password"}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full bg-[#111114] border border-white/10 rounded-xl px-4 py-3 text-[#F2EEE5] placeholder-white/20 focus:outline-none focus:border-[#7B61FF]/50 focus:ring-1 focus:ring-[#7B61FF]/50 transition-all text-sm pr-10"
                    placeholder="••••••••••••••••"
                  />
                  <button type="button" onClick={() => setShowLoginPassword(!showLoginPassword)} className="absolute right-4 top-[32px] text-white/30 hover:text-white transition-colors bg-transparent border-none cursor-pointer">
                    {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                <button 
                  type="submit" 
                  disabled={loginLoading}
                  className="w-full mt-2 py-4 bg-[#F2EEE5] text-[#050506] rounded-xl border-none cursor-pointer text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white hover:shadow-[0_0_20px_rgba(123,97,255,0.2)] transition-all flex justify-center items-center gap-2 active:scale-[0.98]"
                >
                  {loginLoading ? 'AUTHENTICATING...' : 'ACCESS CONSOLE →'}
                </button>
              </form>

              <div className="mt-8 flex justify-center items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-[#7B61FF]" />
                <span className="text-[#96939A] text-[9px] uppercase tracking-widest">Elevated access required</span>
              </div>

            </motion.div>

            {/* Mobile Footer */}
            <div className="md:hidden mt-16 text-center pb-8 flex flex-col items-center">
              <h2 className="text-4xl font-serif text-[#F2EEE5] mb-2 leading-tight">Administrative<br/>access only.</h2>
              <div className="flex items-center justify-center gap-2 mt-4">
                <div className="w-1.5 h-1.5 rounded-full bg-[#7B61FF]" />
                <span className="text-[#96939A] text-[9px] uppercase tracking-widest">Zero-knowledge secured</span>
              </div>
            </div>

          </div>
        </div>
      </div>
    );
  }

  const handleCreateOrganization = async () => {
    if (!newOrgName.trim()) return toast.error("Organization name is required");
    setIsCreatingOrg(true);
    try {
      // Step 1: Ensure user has a public key in their profile
      let userPublicKeyStr: string;
      const { data: profile } = await supabase.from('profiles').select('public_key').eq('id', user.id).single();
      
      if (!profile?.public_key) {
        // Generate RSA key pair if missing (user hasn't visited Dashboard yet)
        const userKeyPair = await generateRsaKeyPair();
        userPublicKeyStr = await exportPublicKey(userKeyPair.publicKey);
        const { error: upsertErr } = await supabase
          .from('profiles')
          .upsert({ id: user.id, email: user.email, public_key: userPublicKeyStr });
        if (upsertErr) throw new Error('Failed to save your encryption key: ' + upsertErr.message);
      } else {
        userPublicKeyStr = profile.public_key;
      }

      // Step 2: Generate Org RSA Key Pair
      const orgKeyPair = await generateRsaKeyPair();
      const orgPublicKeyStr = await exportPublicKey(orgKeyPair.publicKey);
      const orgPrivateKeyStr = await exportPrivateKey(orgKeyPair.privateKey);

      // Step 3: Wrap Org Private Key with the User's Public Key
      const userPublicKey = await importPublicKey(userPublicKeyStr);
      const wrappedOrgKey = await hybridEncryptWithPublicKey(userPublicKey, orgPrivateKeyStr);

      // Step 4: Atomic RPC - create org + make user superadmin
      const { error: rpcError } = await supabase.rpc('create_organization', {
        p_name: newOrgName.trim(),
        p_public_key: orgPublicKeyStr,
        p_wrapped_org_key: wrappedOrgKey
      });
      if (rpcError) throw rpcError;

      toast.success('Organization "' + newOrgName.trim() + '" created successfully!');
      fetchOrganizationData();
    } catch (err: any) {
      console.error('Create org error:', err);
      toast.error(err.message || 'Failed to create organization');
    } finally {
      setIsCreatingOrg(false);
    }
  };

  if (loadingMembers) {
    return (
      <div className="min-h-screen bg-[#050506] text-[#F2EEE5] flex items-center justify-center relative z-10">
        <div className="text-center">
          <Loader2 className="animate-spin text-[#7B61FF] mx-auto mb-4" size={32} />
          <p className="text-[#96939A] text-xs uppercase tracking-widest">Loading Organization</p>
        </div>
      </div>
    );
  }

  if (!orgId) {
    return (
      <div className="min-h-screen bg-[#050506] text-[#F2EEE5] p-6 md:p-12 font-sans relative z-10 flex items-center justify-center">
        <div className="absolute top-0 right-0 w-[50vw] h-[50vw] bg-[#7B61FF]/5 rounded-full blur-[150px] pointer-events-none -translate-y-1/2 translate-x-1/2" />
        <div className="max-w-md w-full bg-[#0A0A0C] border border-white/5 rounded-2xl p-8 shadow-[0_20px_40px_rgba(0,0,0,0.4)] relative z-10">
          <div className="w-12 h-12 rounded-full bg-[#7B61FF]/10 flex items-center justify-center mb-6">
            <Shield className="text-[#7B61FF]" size={24} />
          </div>
          <h2 className="text-2xl font-serif mb-2">Create Organization</h2>
          <p className="text-[#96939A] text-sm font-light mb-8 leading-relaxed">
            Initialize a zero-knowledge workspace. A new cryptographic key pair will be generated exclusively for your organization.
          </p>
          <input 
            type="text" 
            placeholder="Organization Name" 
            value={newOrgName}
            onChange={e => setNewOrgName(e.target.value)}
            className="w-full bg-[#111114] border border-white/10 rounded-xl px-4 py-4 text-white mb-6 focus:outline-none focus:border-[#7B61FF]/50 transition-colors"
          />
          <button 
            onClick={handleCreateOrganization}
            disabled={isCreatingOrg || !newOrgName.trim()}
            className="w-full py-4 bg-[#F2EEE5] text-[#050506] rounded-xl text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isCreatingOrg ? <><Loader2 className="animate-spin" size={16} /> Generating Keys...</> : 'Initialize Workspace'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050506] text-[#F2EEE5] p-6 md:p-12 font-sans relative z-10 overflow-x-hidden selection:bg-white/20">
      <div className="absolute top-0 right-0 w-[50vw] h-[50vw] bg-[#7B61FF]/5 rounded-full blur-[150px] pointer-events-none -translate-y-1/2 translate-x-1/2" />

      <div className="max-w-[1200px] mx-auto relative z-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <Shield className="text-[#7B61FF]" size={24} />
              <span className="text-[#96939A] text-[10px] uppercase tracking-[0.3em] font-medium">Organization Security</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-serif tracking-tight">Superadmin Console</h1>
            <p className="text-[#96939A] text-sm mt-3 max-w-md font-light leading-relaxed">
              Zero-knowledge organizational control. You hold the master keys to manage access, assign credentials, and promote administrators.
            </p>
          </div>
        </div>

        <div className="flex gap-8 border-b border-white/10 mb-8 overflow-x-auto no-scrollbar">
          {['members', 'security', 'audit'].map(tab => (
            <button 
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`pb-4 text-[11px] uppercase tracking-[0.2em] font-semibold transition-colors relative whitespace-nowrap ${activeTab === tab ? 'text-[#F2EEE5]' : 'text-[#96939A] hover:text-white/80'}`}
            >
              {tab === 'members' ? 'Directory & Roles' : tab === 'security' ? 'Credential Access' : 'Audit Logs'}
              {activeTab === tab && (
                <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#7B61FF]" />
              )}
            </button>
          ))}
        </div>

        {activeTab === 'security' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-[#0A0A0C] border border-white/5 rounded-2xl p-8 lg:p-12 shadow-[0_20px_40px_rgba(0,0,0,0.4)] flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="max-w-xl">
              <div className="w-12 h-12 rounded-full bg-blue-500/10 flex items-center justify-center mb-6">
                <ScanLine className="text-blue-400" size={24} />
              </div>
              <h2 className="text-2xl font-serif mb-3">Two-Factor Authentication (TOTP)</h2>
              <p className="text-[#96939A] text-sm font-light leading-relaxed mb-6">
                To perform highly sensitive actions, such as promoting an administrator or accessing organization-wide credentials, you must enroll an authenticator app.
              </p>
              
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${aal === 'aal2' ? 'bg-green-500' : 'bg-red-500 animate-pulse'}`} />
                  <span className="text-xs uppercase tracking-widest text-[#96939A]">
                    {aal === 'aal2' ? 'AAL2 Verified' : 'Not Configured'}
                  </span>
                </div>
              </div>
            </div>
            
            <button 
              onClick={startTotpSetup}
              disabled={setupLoading || aal === 'aal2'}
              className="px-8 py-4 bg-white/5 text-white rounded-xl border border-white/10 text-[11px] uppercase tracking-widest font-semibold hover:bg-white/10 transition-colors disabled:opacity-50"
            >
              {setupLoading ? 'Loading...' : aal === 'aal2' ? 'MFA Enabled' : 'Setup Authenticator'}
            </button>
          </motion.div>
        )}

        {activeTab === 'members' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-[#0A0A0C] border border-white/5 rounded-2xl overflow-hidden shadow-[0_20px_40px_rgba(0,0,0,0.4)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-[#96939A] text-[10px] uppercase tracking-[0.2em]">
                    <th className="py-5 px-6 font-medium">Member</th>
                    <th className="py-5 px-6 font-medium">Role</th>
                    <th className="py-5 px-6 font-medium">Crypto State</th>
                    <th className="py-5 px-6 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingMembers ? (
                    <tr><td colSpan={4} className="py-10 text-center text-[#96939A]"><Loader2 className="animate-spin mx-auto" /></td></tr>
                  ) : members.map((member) => (
                    <tr key={member.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
                      <td className="py-5 px-6">
                        <div className="text-sm font-medium">{member.email}</div>
                        <div className="text-[#96939A] text-[10px] mt-1">Joined {member.joined}</div>
                      </td>
                      <td className="py-5 px-6">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[9px] uppercase tracking-widest font-semibold ${
                          member.role === 'superadmin' ? 'bg-[#7B61FF]/10 text-[#7B61FF]' :
                          member.role === 'admin' ? 'bg-white/10 text-white' :
                          'bg-transparent text-[#96939A]'
                        }`}>
                          {member.role === 'superadmin' && <Shield size={10} />}
                          {member.role}
                        </span>
                      </td>
                      <td className="py-5 px-6">
                        <span className={`text-[10px] uppercase tracking-widest ${member.public_key ? 'text-green-400' : 'text-red-400'}`}>
                          {member.public_key ? 'Ready' : 'No Key'}
                        </span>
                      </td>
                      <td className="py-5 px-6 text-right">
                        <div className="flex items-center justify-end gap-4 opacity-0 group-hover:opacity-100 transition-opacity">
                          {myRole === 'superadmin' && member.role !== 'superadmin' && (
                            <button 
                              onClick={() => handlePromoteClick(member)}
                              className="text-[10px] uppercase tracking-widest text-[#7B61FF] hover:text-white transition-colors flex items-center gap-1"
                            >
                              <Shield size={12} /> Promote
                            </button>
                          )}
                          {myRole === 'superadmin' && member.role === 'superadmin' && member.id !== user.id && (
                            <button 
                              onClick={() => executeDemotion(member)}
                              className="text-[10px] uppercase tracking-widest text-red-400 hover:text-red-300 transition-colors flex items-center gap-1"
                            >
                              <Trash2 size={12} /> Demote
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {activeTab === 'audit' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-[#0A0A0C] border border-white/5 rounded-2xl overflow-hidden shadow-[0_20px_40px_rgba(0,0,0,0.4)] p-6">
             <h3 className="text-xl font-serif mb-6">Security Audit Log</h3>
             <div className="space-y-4">
                {auditLogs.length === 0 ? (
                  <p className="text-[#96939A] text-sm">No audit logs found.</p>
                ) : auditLogs.map(log => (
                  <div key={log.id} className="border border-white/5 bg-[#050506] p-4 rounded-xl flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium mb-1 font-mono text-[#7B61FF]">{log.action}</div>
                      <div className="text-xs text-[#96939A]">{new Date(log.created_at).toLocaleString()}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-[#96939A]">Actor: {log.actor_user_id}</div>
                      <div className="text-xs text-[#96939A]">Target: {log.target_user_id || 'N/A'}</div>
                    </div>
                  </div>
                ))}
             </div>
          </motion.div>
        )}
      </div>

      {/* PROMOTION MODAL */}
      <AnimatePresence>
        {showPromoteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              onClick={() => setShowPromoteModal(false)}
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-[#0A0A0C] border border-white/10 rounded-2xl p-8 max-w-[480px] w-full relative z-10 shadow-[0_40px_80px_rgba(0,0,0,0.6)]"
            >
              {verificationStep === 'confirm' && (
                <>
                  <div className="w-12 h-12 rounded-full bg-[#7B61FF]/10 flex items-center justify-center mb-6">
                    <Shield className="text-[#7B61FF]" size={24} />
                  </div>
                  <h3 className="text-2xl font-serif mb-2">Grant Superadmin access</h3>
                  <p className="text-[#96939A] text-sm font-light mb-6 leading-relaxed">
                    You are about to encrypt the <strong className="text-white">Organization Private Key</strong> for <span className="text-white">{selectedUser?.email}</span>.
                  </p>
                  
                  <div className="p-4 bg-white/[0.02] border border-white/5 rounded-xl mb-8 flex flex-col gap-3">
                    <div className="text-[10px] uppercase tracking-widest text-[#96939A]">Security Checklist</div>
                    <div className="flex items-center gap-2 text-xs text-green-400">
                      <CheckCircle size={14} /> Target encryption key available
                    </div>
                    <div className="flex items-center gap-2 text-xs text-green-400">
                      <CheckCircle size={14} /> MFA verification required
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#96939A]">
                      <AlertCircle size={14} /> Organization key will be securely wrapped
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <button 
                      onClick={() => setShowPromoteModal(false)}
                      className="flex-1 py-3.5 bg-transparent border border-white/10 text-white rounded-xl text-[11px] uppercase tracking-widest font-semibold hover:bg-white/5 transition-colors"
                    >
                      Cancel
                    </button>
                    <button 
                      onClick={() => setVerificationStep('otp')}
                      className="flex-1 py-3.5 bg-[#F2EEE5] text-[#050506] rounded-xl border-none cursor-pointer text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white transition-colors"
                    >
                      Continue
                    </button>
                  </div>
                </>
              )}

              {verificationStep === 'otp' && (
                <>
                  <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center mb-6">
                    <Key className="text-white" size={24} />
                  </div>
                  <h3 className="text-2xl font-serif mb-2">Authenticator Code</h3>
                  <p className="text-[#96939A] text-sm font-light mb-8">
                    Enter the 6-digit code from your authenticator app.
                  </p>
                  
                  {errorMsg && (
                    <div className="p-3 border border-red-500/20 text-[#F2EEE5] bg-red-500/10 text-xs rounded-lg mb-6 flex items-start gap-2">
                      <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={14} />
                      {errorMsg}
                    </div>
                  )}

                  <div className="flex gap-2 justify-between mb-8">
                    {otp.map((digit, i) => (
                      <input
                        key={i} id={`otp-${i}`} type="text" maxLength={1} value={digit}
                        onChange={(e) => handleOtpChange(i, e.target.value)}
                        className="w-12 h-14 bg-[#111114] border border-white/10 rounded-xl text-center text-xl text-white focus:outline-none focus:border-[#7B61FF]/50 focus:ring-1 focus:ring-[#7B61FF]/50"
                      />
                    ))}
                  </div>

                  <button 
                    onClick={executePromotion}
                    disabled={otp.some(d => !d)}
                    className="w-full py-4 bg-[#F2EEE5] text-[#050506] rounded-xl border-none cursor-pointer text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white transition-colors disabled:opacity-50"
                  >
                    Confirm promotion
                  </button>
                </>
              )}

              {verificationStep === 'processing' && (
                <div className="text-center py-10">
                  <Loader2 className="animate-spin text-[#7B61FF] mx-auto mb-6" size={32} />
                  <h3 className="text-xl font-serif mb-2">Processing Cryptography</h3>
                  <div className="text-xs text-[#96939A] font-mono animate-pulse">Wrapping Organization Key...</div>
                </div>
              )}

              {verificationStep === 'success' && (
                <div className="text-center py-6">
                  <motion.div 
                    initial={{ scale: 0 }} animate={{ scale: 1 }}
                    className="w-16 h-16 rounded-full bg-green-500/10 text-green-400 flex items-center justify-center mx-auto mb-6"
                  >
                    <CheckCircle size={32} />
                  </motion.div>
                  <h3 className="text-2xl font-serif mb-2">Superadmin access granted.</h3>
                  <p className="text-[#96939A] text-sm font-light mb-8">
                    The organization key was securely wrapped for this account.
                  </p>
                  <button 
                    onClick={() => setShowPromoteModal(false)}
                    className="px-8 py-3 bg-white/5 text-white rounded-xl border border-white/10 text-[11px] uppercase tracking-widest font-semibold hover:bg-white/10 transition-colors"
                  >
                    Done
                  </button>
                </div>
              )}

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* TOTP Setup Modal (unchanged visual style) */}
      <AnimatePresence>
        {show2FAModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              onClick={() => setShow2FAModal(false)}
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-[#0A0A0C] border border-white/10 rounded-2xl p-8 max-w-[480px] w-full relative z-10 shadow-[0_40px_80px_rgba(0,0,0,0.6)] text-center"
            >
              {setupStep === 'qr' && (
                <>
                  <h3 className="text-2xl font-serif mb-2">Scan QR Code</h3>
                  <p className="text-[#96939A] text-sm font-light mb-6">
                    Open Google Authenticator, Authy, or any TOTP app and scan this barcode.
                  </p>
                  
                  {errorMsg && (
                    <div className="p-3 border border-red-500/20 text-[#F2EEE5] bg-red-500/10 text-xs rounded-lg mb-6 flex items-start gap-2 text-left">
                      {errorMsg}
                    </div>
                  )}

                  {setupLoading ? (
                    <div className="h-[200px] flex items-center justify-center">
                      <Loader2 className="animate-spin text-[#7B61FF]" size={32} />
                    </div>
                  ) : (
                    <>
                      <div className="bg-white p-6 rounded-2xl inline-block mb-6 shadow-[0_0_40px_rgba(255,255,255,0.1)]">
                        {qrCodeUrl ? (
                          <QRCodeSVG value={qrCodeUrl} size={200} level={"H"} />
                        ) : (
                          <div className="w-[200px] h-[200px] bg-gray-100 flex items-center justify-center text-black/50 text-xs">Generating...</div>
                        )}
                      </div>
                      
                      <div className="bg-white/5 border border-white/5 p-4 rounded-xl mb-8 flex justify-between items-center text-left">
                        <div>
                          <div className="text-[10px] text-[#96939A] uppercase tracking-widest mb-1">Secret Key</div>
                          <div className="text-sm font-mono tracking-widest text-[#F2EEE5]/70">{totpSecret}</div>
                        </div>
                      </div>
                    </>
                  )}

                  <div className="flex gap-4">
                    <button 
                      onClick={() => setShow2FAModal(false)}
                      className="flex-1 py-3.5 bg-transparent border border-white/10 text-white rounded-xl text-[11px] uppercase tracking-widest font-semibold hover:bg-white/5 transition-colors"
                    >
                      Cancel
                    </button>
                    <button 
                      onClick={() => { setSetupStep('verify'); setOtp(['','','','','','']); }}
                      disabled={setupLoading || !!errorMsg}
                      className="flex-1 py-3.5 bg-[#F2EEE5] text-[#050506] rounded-xl border-none cursor-pointer text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white transition-colors disabled:opacity-50"
                    >
                      I scanned it
                    </button>
                  </div>
                </>
              )}

              {setupStep === 'verify' && (
                <>
                  <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-6">
                    <Key className="text-white" size={24} />
                  </div>
                  <h3 className="text-2xl font-serif mb-2">Verify Code</h3>
                  <p className="text-[#96939A] text-sm font-light mb-6">
                    Enter the 6-digit code generated by your app.
                  </p>

                  {errorMsg && (
                    <div className="p-3 border border-red-500/20 text-[#F2EEE5] bg-red-500/10 text-xs rounded-lg mb-6 flex items-start gap-2 text-left">
                      {errorMsg}
                    </div>
                  )}
                  
                  <div className="flex gap-2 justify-between mb-8">
                    {otp.map((digit, i) => (
                      <input
                        key={i} id={`otp-${i}`} type="text" maxLength={1} value={digit}
                        onChange={(e) => handleOtpChange(i, e.target.value)}
                        className="w-12 h-14 bg-[#111114] border border-white/10 rounded-xl text-center text-xl text-white focus:outline-none focus:border-[#7B61FF]/50 focus:ring-1 focus:ring-[#7B61FF]/50"
                      />
                    ))}
                  </div>

                  <button 
                    onClick={verifyTotpSetup}
                    disabled={setupLoading || otp.some(d => !d)}
                    className="w-full py-4 bg-[#F2EEE5] text-[#050506] rounded-xl border-none cursor-pointer text-[11px] uppercase tracking-[0.2em] font-semibold hover:bg-white transition-colors disabled:opacity-50"
                  >
                    {setupLoading ? 'Verifying...' : 'Verify & Enable'}
                  </button>
                </>
              )}

              {setupStep === 'success' && (
                <div className="py-6">
                  <motion.div 
                    initial={{ scale: 0 }} animate={{ scale: 1 }}
                    className="w-16 h-16 rounded-full bg-green-500/10 text-green-400 flex items-center justify-center mx-auto mb-6"
                  >
                    <CheckCircle size={32} />
                  </motion.div>
                  <h3 className="text-2xl font-serif mb-2">Authenticator Enabled</h3>
                  <p className="text-[#96939A] text-sm font-light mb-8">
                    Your organization account is now secured with TOTP.
                  </p>
                  <button 
                    onClick={() => setShow2FAModal(false)}
                    className="px-8 py-3 bg-white/5 text-white rounded-xl border border-white/10 text-[11px] uppercase tracking-widest font-semibold hover:bg-white/10 transition-colors"
                  >
                    Done
                  </button>
                </div>
              )}

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
