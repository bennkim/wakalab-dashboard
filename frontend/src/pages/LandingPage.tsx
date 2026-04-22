import HeroSection from '../components/Landing/HeroSection';
import ProblemSection from '../components/Landing/ProblemSection';
import CollaborationSection from '../components/Landing/CollaborationSection';
import FeaturesSection from '../components/Landing/FeaturesSection';
import WorkflowSection from '../components/Landing/WorkflowSection';
import DemoSection from '../components/Landing/DemoSection';
import SocialProofSection from '../components/Landing/SocialProofSection';
import PricingSection from '../components/Landing/PricingSection';
import ContactSection from '../components/Landing/ContactSection';
import CTASection from '../components/Landing/CTASection';
import SEOHead from '../components/SEOHead';

export default function LandingPage() {
  return (
    <div className="flex flex-col">
      <SEOHead page="landing" />
      <HeroSection />
      <ProblemSection />
      <CollaborationSection />
      <WorkflowSection />
      <FeaturesSection />
      <DemoSection />
      <SocialProofSection />
      <PricingSection />
      <ContactSection />
      <CTASection />
    </div>
  );
}
