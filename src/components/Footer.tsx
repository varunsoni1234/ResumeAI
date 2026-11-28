import { Link } from "react-router-dom";
import { FileText } from "lucide-react";

const Footer = () => (
  <footer className="bg-card border-t border-border mt-auto">
    <div className="container mx-auto px-4 py-12">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="space-y-3">
          <Link to="/" className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
            <div className="h-8 w-8 rounded-lg hero-gradient flex items-center justify-center">
              <FileText className="h-4 w-4 text-primary-foreground" />
            </div>
            ResumeAI
          </Link>
          <p className="text-sm text-muted-foreground">
            Build ATS-friendly resumes in minutes. Stand out and land your dream job.
          </p>
        </div>

        <div>
          <h4 className="font-display font-semibold text-foreground mb-3">Product</h4>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><Link to="/themes" className="hover:text-foreground transition-colors">Templates</Link></li>
            <li><Link to="/" className="hover:text-foreground transition-colors">Features</Link></li>
            <li><Link to="/" className="hover:text-foreground transition-colors">Pricing</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-display font-semibold text-foreground mb-3">Company</h4>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><Link to="/" className="hover:text-foreground transition-colors">About</Link></li>
            <li><Link to="/contact" className="hover:text-foreground transition-colors">Contact</Link></li>
            <li><Link to="/" className="hover:text-foreground transition-colors">Blog</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-display font-semibold text-foreground mb-3">Contact</h4>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>hello@resumeai.com</li>
            <li>+1 (555) 123-4567</li>
            <li>San Francisco, CA</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-border mt-8 pt-6 flex items-center justify-between text-sm text-muted-foreground">
        <span>© {new Date().getFullYear()} ResumeAI. All rights reserved.</span>
        <span className="text-xs italic">Made with design in mind</span>
      </div>
    </div>
  </footer>
);

export default Footer;
