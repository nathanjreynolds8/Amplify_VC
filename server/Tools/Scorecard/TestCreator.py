from server.Tools.Scorecard.Scorecard_Creator import create_scorecard
output = create_scorecard("uploads/uttervision.pdf", "outputs", company_name="Utter Vision")
print(output)
