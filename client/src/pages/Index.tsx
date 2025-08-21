import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart3, Copy, Mail, Settings, ArrowRight, Heart, Search, Users } from "lucide-react";
const tools = [{
  title: "Pipeline Automation",
  description: "Streamline your deal pipeline with automated workflows and intelligent routing.",
  icon: Settings,
  href: "/pipeline",
  color: "text-amplify-red",
  bgColor: "bg-amplify-red/10"
}, {
  title: "Scorecard Creator",
  description: "Create comprehensive investment scorecards to evaluate potential opportunities with standardized metrics.",
  icon: BarChart3,
  href: "/scorecard",
  color: "text-amplify-blue",
  bgColor: "bg-amplify-blue/10"
}, {
  title: "Duplicates Detector",
  description: "Identify and eliminate duplicate entries in your portfolio data to maintain data integrity.",
  icon: Copy,
  href: "/duplicates",
  color: "text-amplify-green",
  bgColor: "bg-amplify-green/10"
}, {
  title: "Newsletter Summarizer",
  description: "Automatically summarize industry newsletters and market reports for quick insights.",
  icon: Mail,
  href: "/newsletter",
  color: "text-amplify-accent",
  bgColor: "bg-amplify-accent/10"
}];
const features = [{
  icon: Heart,
  title: "Impact-Driven Investing",
  description: "We focus on investing in companies that create positive social or environmental impact while delivering strong returns."
}, {
  icon: Search,
  title: "Detailed Sector Focus",
  description: "Our investment approach combines rigorous sector analysis with real-world expertise gained from building companies, managing institutional capital, and sourcing deals in venture capital."
}, {
  icon: Users,
  title: "Experienced Team",
  description: "Diverse backgrounds spanning successful startups, banking, and VC ensure comprehensive due diligence and strategic guidance."
}];
const Index = () => {
  return <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative pt-20 pb-6 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto text-center">
          <div className="space-y-8">
            <div className="space-y-4">
              <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold text-foreground">
                <span className="bg-gradient-to-r from-amplify-blue to-amplify-blue-light bg-clip-text text-transparent">
                  Amplify
                </span>{" "}
                <span className="text-pink-500">
                  Capital
                </span>
              </h1>
            </div>
          </div>
        </div>
      </section>

      {/* Tools Section */}
      <section id="tools" className="py-6 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold text-foreground mb-4 text-green-700">
              Investment Tools Suite
            </h2>
            <p className="text-gray-600 mt-4">
              Comprehensive tools designed for investment professionals to optimize their workflow 
              and decision-making process.
            </p>

            <p className="mt-2">
              <a
                href="/Amplify_Site_Handbook.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 underline hover:text-blue-800"
              >
                See the Handbook here
              </a>
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {tools.map(tool => <Card key={tool.title} className="group hover:shadow-xl transition-all duration-300 transform hover:-translate-y-2 border-0 shadow-lg">
                <CardHeader className="pb-4">
                  <div className={`w-12 h-12 rounded-lg ${tool.bgColor} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300`}>
                    <tool.icon className={`w-6 h-6 ${tool.color}`} />
                  </div>
                  <CardTitle className="text-2xl font-bold text-foreground group-hover:text-amplify-blue transition-colors">
                    {tool.title}
                  </CardTitle>
                  <CardDescription className="text-base text-muted-foreground leading-relaxed">
                    {tool.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <Button variant="amplify-outline" asChild className="w-full group-hover:bg-amplify-blue group-hover:text-white">
                    <Link to={tool.href} className="group/link">
                      Launch Tool
                      <ArrowRight className="w-4 h-4 group-hover/link:translate-x-1 transition-transform" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>)}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-muted/30">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-4xl font-bold text-foreground mb-4">
              Why Choose Amplify Capital
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {features.map((feature, index) => <div key={feature.title} className="text-center group">
                <div className="w-16 h-16 bg-gradient-to-br from-amplify-blue to-amplify-blue-light rounded-full flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform duration-300 shadow-lg">
                  <feature.icon className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-xl font-bold text-foreground mb-3">
                  {feature.title}
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  {feature.description}
                </p>
              </div>)}
          </div>
        </div>
      </section>
    </div>;
};
export default Index;