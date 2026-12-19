# EDA : Process of analysing and summerizing the dataset
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
# Load Dataset
df = pd.read_csv("hypertension-care-Ai/dataset/Hypertension-risk-model-main.csv")
# Data Inspection
# check dataset dimensions 
print("Number of rows and columns:",df.shape)
# display first 5 rows to dataset loaded correctly
print(df.head())
# ensure that daatset look consistant from beginning to end
print(df.tail())
# check column names
print(df.columns.tolist())
# Information about dataset : column names , number of non-null values , datatypes , memory usage 
print(df.info())  
# check missing values
print(df.isnull().sum())
# sum of all null values
print("Total Missing values :",df.isnull().sum().sum())
# check duplicate records
print("Duplicate records: ",df.duplicated().sum())
# summary statistics 
# describe : gives count,mean,std,min,max,quartiles(25,50,75) for every column
print(df.describe())
# understanding target varibale
print(df["Risk"].value_counts())
# percentage distribution
print(df["Risk"].value_counts(normalize=True)*100)
# Visualze Dataset
# traget class distribution
sns.countplot(data=df , x="Risk")
plt.title("Hypertension Risk Distribution")
plt.show()
# numerical feature distributions
df.hist(figsize=(15,12))
plt.tight_layout()
plt.show()
# correlation heatmap
plt.figure(figsize=(12,8))
sns.heatmap(df.corr(numeric_only=True),annot=True,cmap='coolwarm',fmt='.2f')
plt.title("Feature correlation heatmap")
plt.show()
# data quality checks
# unique values in categorical/binary columns
# checking for values other than 0 & 1
binary_cols = [
    "male",
    "currentSmoker",
    "BPMeds",
    "diabetes",
    "Risk"
]
for col in binary_cols:
    print(col,df[col].unique())
# for float cols
print(df[["cigsPerDay","totChol","sysBP","diaBP","BMI","heartRate","glucose"]].quantile(
    [0.01,0.25,0.50,0.75,0.95,0.99]
))
# outlier detection of float cols for 1st 5 rows
cols = ["cigsPerDay","totChol","sysBP","diaBP","BMI","heartRate","glucose"]
for col in cols:
    print(f'\nTop 5 values in {col}:')
    print(df[col].nlargest(5))
# check impossible BP vlaues
print("Systolic <= Diastolic: ",(df['sysBP'] <= df['diaBP']).sum())
# check numercial ranges 
# transpose
print(df.describe().T)
# checking outliers
plt.figure(figsize=(14,7))
sns.boxplot(data=df.select_dtypes(include="number"))
plt.xticks(rotation=45)
plt.title("Outlier Detection")
plt.tight_layout()
plt.show()
# data consistancy checks
# check smoking consistancy
print(pd.crosstab(df["currentSmoker"],df["cigsPerDay"],dropna=False).T)
# checking extreme values
check_cols = [
    "totChol",
    "sysBP",
    "diaBP",
    "BMI",
    "heartRate",
    "glucose"
]
for col in check_cols:
    print(f"\n{col}")
    print(df.nlargest(5,col)[[col,"Risk"]])
# to check multiple unusal values occur together in the same records
extreme_indices = [3008,3160,1111,481,1189,2657,3142,2893,2909]
columns_to_check = ["age","male","currentSmoker","cigsPerDay","BPMeds","diabetes",
                    "totChol","sysBP","diaBP","BMI","heartRate","glucose","Risk"]
print(df.loc[extreme_indices,columns_to_check])
# Analysing NUll values
# for cigsPerDay
print(df[df["cigsPerDay"].isnull()]["currentSmoker"].value_counts())
print(df.groupby("currentSmoker")["cigsPerDay"].median())
# for BPMeds
print(df["BPMeds"].value_counts(dropna=False))
print(pd.crosstab(df["BPMeds"],df["Risk"],dropna=False))
print(pd.crosstab(df["BPMeds"].isnull(),df["Risk"],normalize="columns")*100)
# for totChol
print(df["totChol"].describe())
print(df.groupby("Risk")["totChol"].median())
# for BMI
print(df["BMI"].describe())
print(df.groupby("Risk")["BMI"].median())
# for heartrate
print(df["heartRate"].describe())
print(df.groupby("Risk")["heartRate"].median())
# for glucose
print(df["glucose"].describe())
print(df.groupby("Risk")["glucose"].median())
print(pd.crosstab(df["glucose"].isnull(),df["Risk"],normalize="columns")*100)
print(df[["male","age","currentSmoker","cigsPerDay","BPMeds","diabetes","totChol","sysBP",
          "diaBP","BMI","heartRate","glucose"]].min())
print(df[["male","age","currentSmoker","cigsPerDay","BPMeds","diabetes","totChol","sysBP",
          "diaBP","BMI","heartRate","glucose"]].max())