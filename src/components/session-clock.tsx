"use client";

import {useEffect,useMemo,useState} from "react";
import styles from "./session-clock.module.css";
import {isSessionOpen} from "@/lib/market-sessions.mjs";

type MarketSession={city:string;market:string;open:number;close:number};
type MarketCountry={country:string;city:string;timeZone:string};

const sessions:MarketSession[]=[
  {city:"Mumbai",market:"India",open:3.5,close:11.5},
  {city:"Dubai",market:"Dubai",open:4,close:13},
  {city:"Singapore",market:"Singapore",open:1,close:9},
  {city:"London",market:"UK",open:8,close:17},
  {city:"New York",market:"United States · NY",open:13,close:22},
];
const countries:MarketCountry[]=[
  {country:"Australia",city:"Sydney",timeZone:"Australia/Sydney"},
  {country:"Bahrain",city:"Manama",timeZone:"Asia/Bahrain"},
  {country:"Brazil",city:"São Paulo",timeZone:"America/Sao_Paulo"},
  {country:"Canada",city:"Toronto",timeZone:"America/Toronto"},
  {country:"China",city:"Shanghai",timeZone:"Asia/Shanghai"},
  {country:"France",city:"Paris",timeZone:"Europe/Paris"},
  {country:"Germany",city:"Frankfurt",timeZone:"Europe/Berlin"},
  {country:"Hong Kong",city:"Hong Kong",timeZone:"Asia/Hong_Kong"},
  {country:"India",city:"Mumbai",timeZone:"Asia/Kolkata"},
  {country:"Indonesia",city:"Jakarta",timeZone:"Asia/Jakarta"},
  {country:"Ireland",city:"Dublin",timeZone:"Europe/Dublin"},
  {country:"Israel",city:"Tel Aviv",timeZone:"Asia/Jerusalem"},
  {country:"Italy",city:"Milan",timeZone:"Europe/Rome"},
  {country:"Japan",city:"Tokyo",timeZone:"Asia/Tokyo"},
  {country:"Malaysia",city:"Kuala Lumpur",timeZone:"Asia/Kuala_Lumpur"},
  {country:"Mexico",city:"Mexico City",timeZone:"America/Mexico_City"},
  {country:"Netherlands",city:"Amsterdam",timeZone:"Europe/Amsterdam"},
  {country:"New Zealand",city:"Auckland",timeZone:"Pacific/Auckland"},
  {country:"Nigeria",city:"Lagos",timeZone:"Africa/Lagos"},
  {country:"Norway",city:"Oslo",timeZone:"Europe/Oslo"},
  {country:"Qatar",city:"Doha",timeZone:"Asia/Qatar"},
  {country:"Saudi Arabia",city:"Riyadh",timeZone:"Asia/Riyadh"},
  {country:"Singapore",city:"Singapore",timeZone:"Asia/Singapore"},
  {country:"South Africa",city:"Johannesburg",timeZone:"Africa/Johannesburg"},
  {country:"South Korea",city:"Seoul",timeZone:"Asia/Seoul"},
  {country:"Spain",city:"Madrid",timeZone:"Europe/Madrid"},
  {country:"Sweden",city:"Stockholm",timeZone:"Europe/Stockholm"},
  {country:"Switzerland",city:"Zurich",timeZone:"Europe/Zurich"},
  {country:"Thailand",city:"Bangkok",timeZone:"Asia/Bangkok"},
  {country:"United Arab Emirates",city:"Dubai",timeZone:"Asia/Dubai"},
  {country:"United Kingdom",city:"London",timeZone:"Europe/London"},
  {country:"United States",city:"New York",timeZone:"America/New_York"},
];
const scaleLabels12=["12 AM","04 AM","08 AM","12 PM","04 PM","08 PM","12 AM"];

function formatTime(date:Date|null,timeZone:string){
  if(!date)return "--:--";
  return new Intl.DateTimeFormat("en-GB",{timeZone,hour:"2-digit",minute:"2-digit",hour12:true}).format(date).replace(/\b(am|pm)\b/gi,value=>value.toUpperCase());
}

function SessionBar({session,hourUtc,utcPosition,index}:{session:MarketSession;hourUtc:number|null;utcPosition:number|null;index:number}){
  const open=hourUtc===null?false:isSessionOpen(session,hourUtc);
  const segments=session.open<session.close
    ?[{from:session.open,to:session.close}]
    :[{from:session.open,to:24},{from:0,to:session.close}];
  return <div className={styles.track} aria-label={`${session.city} trading hours`}>
    {segments.map((segment,part)=><span key={part} className={`${styles.sessionSegment} ${open?styles.open:styles.closed}`} style={{left:`${segment.from/24*100}%`,width:`${(segment.to-segment.from)/24*100}%`,animationDelay:`${index*90+part*70}ms`}}/>)}
    {utcPosition!==null&&<span className={styles.nowMarker} style={{left:`${utcPosition*100}%`}} aria-hidden="true"/>}
  </div>;
}

export function SessionClock(){
  const [now,setNow]=useState<Date|null>(null);
  const [countryQuery,setCountryQuery]=useState("");
  const [selectedCountry,setSelectedCountry]=useState(countries.find(item=>item.country==="United Arab Emirates")!);
  const [selectedLabel,setSelectedLabel]=useState("Dubai");

  useEffect(()=>{
    setNow(new Date());
    const interval=window.setInterval(()=>setNow(new Date()),30_000);
    return ()=>window.clearInterval(interval);
  },[]);

  const utcPosition=now?(now.getUTCHours()*3600+now.getUTCMinutes()*60+now.getUTCSeconds()+now.getUTCMilliseconds()/1000)/86_400:null;
  const hourUtc=utcPosition===null?null:utcPosition*24;
  const utcTime=formatTime(now,"UTC");
  const countryTime=formatTime(now,selectedCountry.timeZone);
  const suggestions=useMemo(()=>{
    const query=countryQuery.trim().toLocaleLowerCase();
    return query?countries.filter(item=>item.country.toLocaleLowerCase().includes(query)||item.city.toLocaleLowerCase().includes(query)).slice(0,6):[];
  },[countryQuery]);

  function selectCountry(country:MarketCountry,label=country.country){setSelectedCountry(country);setSelectedLabel(label);setCountryQuery("");}

  return <section className={styles.section} aria-labelledby="session-clock-title">
    <div className={styles.inner}>
      <header className={styles.header}>
        <div className={styles.headingCopy}>
          <div className={styles.headerEyebrow} id="session-clock-title">THE 24-HOUR MARKET · UTC</div>
          <h2 className={styles.sectionTitle}>Forex market sessions</h2>
          <p className={styles.sectionIntro}>Five market locations, aligned to the UTC day.</p>
        </div>
        <div className={styles.clockTools}>
          <div className={styles.utcClock}><time>{utcTime}</time><span>UTC</span></div>
        </div>
      </header>
      <div className={styles.countryClock}>
        <div className={styles.countryTools}>
          <div className={styles.countrySearch}>
            <label htmlFor="market-country-search">Find another country</label>
            <input id="market-country-search" type="search" list="market-country-options" placeholder="Search country or market city" value={countryQuery} onChange={event=>{const value=event.target.value;const query=value.trim().toLocaleLowerCase();setCountryQuery(value);const match=countries.find(item=>item.country.toLocaleLowerCase()===query||item.city.toLocaleLowerCase()===query||(query==="uk"&&item.country==="United Kingdom")||(query==="dubai"&&item.city==="Dubai"));if(match)selectCountry(match,query==="uk"?"UK":query==="dubai"?"Dubai":match.country)}} aria-describedby="market-country-help"/>
            <datalist id="market-country-options">{countries.map(item=><option key={item.country} value={item.country}>{item.city}</option>)}</datalist>
            <span id="market-country-help">Search for a country to see its local market time.</span>
          </div>
        </div>
        <div className={styles.countryTime} aria-live="polite"><span>LOCAL MARKET TIME · {selectedCountry.city.toUpperCase()}</span><time>{countryTime}</time><small>{selectedLabel}</small></div>
      </div>
      <div className={styles.sessions}>
        {sessions.map((session,index)=>{
          const open=hourUtc!==null&&isSessionOpen(session,hourUtc);
          return <div className={styles.sessionRow} key={session.city}>
            <div className={styles.sessionLabel}><span>{session.city}</span><small className={styles.marketName}>{session.market}</small><small className={open?styles.openText:styles.closedText}>{open?"OPEN":"CLOSED"}</small></div>
            <SessionBar session={session} hourUtc={hourUtc} utcPosition={utcPosition} index={index}/>
          </div>;
        })}
      </div>
      <div className={styles.scaleRow} aria-hidden="true"><span/><div className={styles.scale}>{scaleLabels12.map((label,index)=><span key={`${label}-${index}`} style={{left:`${index/(scaleLabels12.length-1)*100}%`}}>{label}</span>)}</div></div>
      <div className={styles.timelineLegend}><span><i className={styles.legendSession}/>Active session</span><span><i className={styles.legendNow}/>Current time</span></div>
      <p className={styles.footnote}>Approximate local forex market windows converted to UTC. Timings may shift with daylight saving. Educational illustration only.</p>
    </div>
  </section>;
}
